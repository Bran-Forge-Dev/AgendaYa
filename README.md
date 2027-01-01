# AgendaYa

Sistema de reservas **multi-tenant** donde los clientes del negocio agendan
por un link público — **sin crear cuenta** — y la disponibilidad se actualiza
en vivo para todos los que tengan la página abierta.

**Demo en vivo:** https://agendaya.branforgedev.com
**Reserva una cita de verdad (sin registro):**
https://agendaya.branforgedev.com/agendar/barberia-demo

Parte de la suite [BranForge](https://branforgedev.com) junto a NeoVenta POS
y K-Profit — comparten proyecto Supabase con aislamiento por `app_metadata`.

## Qué hace

- **Reservas públicas** — cada negocio tiene su página `/agendar/:slug`
  con link y QR; el cliente elige servicio → fecha/hora → confirma, sin
  registrarse
- **Horarios en vivo** — los slots ocupados desaparecen al instante vía
  Supabase Realtime sobre un espejo de ocupación sin PII
- **Cero dobles citas** — constraint `EXCLUDE USING gist` en Postgres
  resuelve la carrera entre dos clientes, no la UI
- **Correos automáticos** — confirmación con liga de cancelación,
  recordatorio ~24h antes, y aviso de cancelación a la otra parte
- **Panel del negocio** — calendario mensual, citas del día, cancelar,
  marcar completada/no asistió, onboarding completo (negocio, servicios,
  horarios)
- **Anti-spam server-side** — enfriamiento por teléfono + tope de citas
  activas, todo validado en RPCs `security definer`

## Arquitectura

```mermaid
flowchart LR
    subgraph Cliente público
        A[/agendar/:slug/]
    end
    subgraph Supabase
        B[(Postgres<br/>res_* + RLS)]
        C[res_ocupacion<br/>espejo sin PII]
        D[Edge Function<br/>enviar-correo-cita]
        E[pg_net webhook]
        F[pg_cron 30min]
    end
    G[Resend]
    subgraph Dueño
        H[/panel/]
    end

    A -->|RPC security definer| B
    B -->|trigger| C
    C -->|Realtime| A
    B -->|INSERT/UPDATE trigger| E
    E -->|x-webhook-secret| D
    F -->|recordatorios| D
    D --> G
    H -->|RLS: propietario_id = auth.uid| B
```

## Decisiones técnicas

**El servidor es autoridad.** Precios, duración, disponibilidad y anti-spam
se validan en funciones `security definer`; el cliente solo propone. El
rol `anon` no puede leer `res_citas` jamás — solo ejecuta RPCs públicas.

**Espejo sin PII para Realtime.** `res_citas` guarda nombre/teléfono/correo
del cliente; `res_ocupacion` es una réplica con solo `(negocio_id,
inicia_en, termina_en)` expuesta a `SELECT` público + publication Realtime.
Así la disponibilidad es en vivo sin filtrar datos personales.

**Multi-app sobre auth compartido.** AgendaYa y NeoVenta comparten
`auth.users`. Cada usuario lleva `app_metadata.apps` (solo editable con
service_role) y las políticas exigen `res_es_usuario_agendaya()` — un JWT
de otra app tiene acceso nulo a `res_*`.

**Emails sin servidores.** Trigger `pg_net` en `res_citas` → Edge Function
→ Resend, con secreto del webhook en Supabase Vault (nunca en el repo).
Recordatorios vía `pg_cron` cada 30 min con flag `recordatorio_enviado`.

## Stack

| Capa | Tech |
|---|---|
| Frontend | React 19 + Vite 8 + react-router-dom + lucide-react |
| Backend | Supabase (Postgres, Auth, RLS, Realtime, Edge Functions, Vault, pg_net, pg_cron) |
| Correos | Resend (dominio verificado con DKIM) |
| Deploy | Vercel (`vercel.json` con rewrites SPA) |

## Estructura

```
src/
  lib/supabase.js, sesion.js, tiempo.js
  componentes/        Marca, Topbar, Pie, Vacio, ModalConfirmar, EnlacePublico
  paginas/            Inicio, Planes, Ingresar, Agendar, Cancelar,
                      Panel, Configuracion
supabase/
  schema.sql          espejo de todas las migraciones
  migracion-NNN-*.sql migraciones versionadas (nunca editar aplicadas)
  functions/enviar-correo-cita/index.ts
```

## Desarrollo

```bash
cp .env.example .env   # VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # http://localhost:5173
npm run build && npm run lint
```

Migraciones: correr `supabase/migracion-*.sql` en orden en el SQL Editor
(y actualizar `schema.sql` en el mismo cambio).

Secretos Edge Function: `RESEND_API_KEY`, `WEBHOOK_SECRET`, `APP_URL`,
`CORREO_FROM`. Secretos Vault (webhook): `agendaya_webhook_url`,
`agendaya_webhook_secret`, `agendaya_anon_key`.

Ver `AGENTS.md` para convenciones completas y arquitectura de acceso.
