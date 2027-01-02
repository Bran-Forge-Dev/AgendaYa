-- =====================================================================
-- AgendaYa — migracion-008: suscripciones y admin
--
-- Control de plan por negocio:
--   activo      kill switch manual (fraude, baja, abuso)
--   plan_vence  auto-bloqueo sin cron: las RPCs públicas exigen
--               activo AND (plan_vence IS NULL OR plan_vence >= hoy
--               en la zona del negocio). Pagó → editar la fecha.
-- Admin: app_metadata.admin = true (+ tag 'agendaya') habilita las
-- RPCs res_admin_* para listar negocios y editar plan/estado.
-- Las citas ya agendadas no se tocan: cancelación pública y
-- recordatorios siguen funcionando (el cliente no tiene la culpa).
-- =====================================================================

alter table res_negocios
  add column activo boolean not null default true,
  add column plan_vence date;

-- ¿El negocio puede recibir reservas nuevas?
create or replace function res_negocio_operando(n res_negocios)
returns boolean
language sql
stable
set search_path = public
as $$
  select n.activo
     and (n.plan_vence is null
          or n.plan_vence >= (now() at time zone n.zona_horaria)::date);
$$;

-- La página pública solo existe si el negocio está operando.
create or replace function res_negocio_publico(p_slug text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'id',           n.id,
    'nombre',       n.nombre,
    'slug',         n.slug,
    'zona_horaria', n.zona_horaria,
    'servicios', coalesce((
      select json_agg(json_build_object(
        'id',               s.id,
        'nombre',           s.nombre,
        'descripcion',      s.descripcion,
        'duracion_minutos', s.duracion_minutos,
        'precio',           s.precio
      ) order by s.nombre)
      from res_servicios s
      where s.negocio_id = n.id and s.activo
    ), '[]'::json),
    'horarios', coalesce((
      select json_agg(json_build_object(
        'dia_semana',  h.dia_semana,
        'hora_inicio', h.hora_inicio,
        'hora_fin',    h.hora_fin
      ) order by h.dia_semana, h.hora_inicio)
      from res_horarios h
      where h.negocio_id = n.id and h.activo
    ), '[]'::json)
  )
  from res_negocios n
  where n.slug = p_slug and res_negocio_operando(n);
$$;

-- Disponibilidad: igual, nada si no está operando (defensa en
-- profundidad por si alguien tenía la página abierta al expirar).
create or replace function res_disponibilidad(
  p_slug        text,
  p_fecha       date,
  p_servicio_id uuid
)
returns table (inicia_en timestamptz, termina_en timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_negocio res_negocios;
  v_dur     integer;
begin
  select * into v_negocio
  from res_negocios n
  where n.slug = p_slug and res_negocio_operando(n);
  if not found then return; end if;

  select s.duracion_minutos into v_dur
  from res_servicios s
  where s.id = p_servicio_id and s.negocio_id = v_negocio.id and s.activo;
  if not found then return; end if;

  return query
  with bloques as (
    select h.hora_inicio, h.hora_fin
    from res_horarios h
    where h.negocio_id = v_negocio.id
      and h.activo
      and h.dia_semana = extract(dow from p_fecha)::smallint
  ),
  candidatos as (
    select
      ((p_fecha + b.hora_inicio)::timestamp
        + g.paso * v_negocio.intervalo_minutos * interval '1 minute')
        at time zone v_negocio.zona_horaria as ini
    from bloques b
    cross join lateral generate_series(
      0,
      floor(
        (extract(epoch from (b.hora_fin - b.hora_inicio)) / 60 - v_dur)
        / v_negocio.intervalo_minutos
      )::int
    ) as g(paso)
  )
  select c.ini, c.ini + make_interval(mins => v_dur)
  from candidatos c
  where c.ini > now()
    and not exists (
      select 1
      from res_citas ci
      where ci.negocio_id = v_negocio.id
        and ci.estado = 'confirmada'
        and tstzrange(ci.inicia_en, ci.termina_en, '[)')
            && tstzrange(c.ini, c.ini + make_interval(mins => v_dur), '[)')
    )
  order by c.ini;
end;
$$;

-- Reserva pública: distingue "no existe" de "no está operando".
create or replace function res_crear_cita_publica(
  p_slug        text,
  p_servicio_id uuid,
  p_fecha       date,
  p_hora        time,
  p_nombre      text,
  p_telefono    text,
  p_correo      text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_negocio res_negocios;
  v_dur     integer;
  v_ini     timestamptz;
  v_cita    res_citas;
begin
  p_nombre := btrim(coalesce(p_nombre, ''));
  p_telefono := btrim(coalesce(p_telefono, ''));
  p_correo := nullif(btrim(coalesce(p_correo, '')), '');

  if char_length(p_nombre) < 2 or char_length(p_nombre) > 120 then
    return json_build_object('ok', false, 'error', 'nombre_invalido');
  end if;
  if p_telefono !~ '^\+?[0-9 ()-]{7,20}$' then
    return json_build_object('ok', false, 'error', 'telefono_invalido');
  end if;
  if p_correo is not null and p_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return json_build_object('ok', false, 'error', 'correo_invalido');
  end if;

  select * into v_negocio from res_negocios n where n.slug = p_slug;
  if not found then
    return json_build_object('ok', false, 'error', 'negocio_no_encontrado');
  end if;
  if not res_negocio_operando(v_negocio) then
    return json_build_object('ok', false, 'error', 'negocio_inactivo');
  end if;

  select s.duracion_minutos into v_dur
  from res_servicios s
  where s.id = p_servicio_id and s.negocio_id = v_negocio.id and s.activo;
  if not found then
    return json_build_object('ok', false, 'error', 'servicio_no_disponible');
  end if;

  v_ini := (p_fecha + p_hora)::timestamp at time zone v_negocio.zona_horaria;

  if v_ini <= now() then
    return json_build_object('ok', false, 'error', 'horario_pasado');
  end if;

  -- El hueco completo debe caber en un bloque laboral activo de ese día.
  if not exists (
    select 1
    from res_horarios h
    where h.negocio_id = v_negocio.id
      and h.activo
      and h.dia_semana = extract(dow from p_fecha)::smallint
      and p_hora >= h.hora_inicio
      and (p_fecha + p_hora)::timestamp + make_interval(mins => v_dur)
          <= (p_fecha + h.hora_fin)::timestamp
  ) then
    return json_build_object('ok', false, 'error', 'fuera_de_horario');
  end if;

  -- Anti-spam: enfriamiento de 1 min entre reservas del mismo teléfono
  -- y máximo de 5 citas futuras activas por teléfono en el negocio.
  if exists (
    select 1 from res_citas
    where negocio_id = v_negocio.id
      and cliente_telefono = p_telefono
      and creado_en > now() - interval '1 minute'
  ) then
    return json_build_object('ok', false, 'error', 'demasiado_rapido');
  end if;

  if (
    select count(*) from res_citas
    where negocio_id = v_negocio.id
      and cliente_telefono = p_telefono
      and estado = 'confirmada'
      and inicia_en > now()
  ) >= 5 then
    return json_build_object('ok', false, 'error', 'limite_citas');
  end if;

  insert into res_citas (
    negocio_id, servicio_id, fecha_local, inicia_en, termina_en,
    cliente_nombre, cliente_telefono, cliente_correo
  ) values (
    v_negocio.id, p_servicio_id, p_fecha, v_ini,
    v_ini + make_interval(mins => v_dur),
    p_nombre, p_telefono, p_correo
  )
  returning * into v_cita;

  return json_build_object(
    'ok', true,
    'cita_id', v_cita.id,
    'inicia_en', v_cita.inicia_en,
    'termina_en', v_cita.termina_en,
    'token_cancelacion', v_cita.token_cancelacion
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Admin: rol en app_metadata.admin = true sobre un usuario con tag
-- 'agendaya'. Las RPCs validan el JWT; sin rol, lista vacía y error.
-- ---------------------------------------------------------------------

create or replace function res_es_admin_agendaya()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' -> 'apps') ? 'agendaya', false)
    and coalesce(
      (auth.jwt() -> 'app_metadata' ->> 'admin')::boolean, false);
$$;

-- Lista de negocios para el dashboard /admin.
create or replace function res_admin_negocios()
returns table (
  id uuid,
  nombre text,
  slug text,
  activo boolean,
  plan_vence date,
  correo_propietario text,
  citas_proximas bigint,
  creado_en timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not res_es_admin_agendaya() then return; end if;
  return query
    select
      n.id, n.nombre, n.slug, n.activo, n.plan_vence,
      u.email::text,
      (select count(*) from res_citas c
        where c.negocio_id = n.id
          and c.estado = 'confirmada'
          and c.inicia_en > now()),
      n.creado_en
    from res_negocios n
    join auth.users u on u.id = n.propietario_id
    order by n.creado_en;
end;
$$;

-- Editar plan/estado desde /admin.
create or replace function res_admin_actualizar_negocio(
  p_negocio    uuid,
  p_activo     boolean,
  p_plan_vence date
)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not res_es_admin_agendaya() then
    return json_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  update res_negocios
    set activo = p_activo, plan_vence = p_plan_vence
    where id = p_negocio;
  if not found then
    return json_build_object('ok', false, 'error', 'no_encontrado');
  end if;
  return json_build_object('ok', true);
end;
$$;

grant execute on function res_admin_negocios() to authenticated;
grant execute on function res_admin_actualizar_negocio(uuid, boolean, date)
  to authenticated;

-- Etiquetar tu usuario como admin (correr UNA vez con tu correo):
--   update auth.users
--   set raw_app_meta_data = raw_app_meta_data
--     || '{"apps": ["agendaya"], "admin": true}'::jsonb
--   where email = 'tu@correo.com';
