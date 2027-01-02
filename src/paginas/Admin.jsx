import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ShieldCheck, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { tieneAccesoAgendaya, esAdminAgendaya } from '../lib/sesion'
import Topbar from '../componentes/Topbar'
import Pie from '../componentes/Pie'
import Vacio from '../componentes/Vacio'

function Admin() {
  const navegar = useNavigate()
  const [estado, setEstado] = useState('cargando')
  const [negocios, setNegocios] = useState([])
  const [hoy, setHoy] = useState('')
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.rpc('res_admin_negocios')
    setNegocios(data ?? [])
  }, [])

  useEffect(() => {
    async function init() {
      const { data: sesion } = await supabase.auth.getSession()
      const user = sesion.session?.user
      if (!user || !tieneAccesoAgendaya(user)) {
        navegar('/ingresar')
        return
      }
      if (!esAdminAgendaya(user)) {
        navegar('/panel')
        return
      }
      setHoy(new Date().toISOString().slice(0, 10))
      await cargar()
      setEstado('listo')
    }
    init()
  }, [navegar, cargar])

  function editar(id, campo, valor) {
    setNegocios(
      negocios.map((n) => (n.id === id ? { ...n, [campo]: valor } : n))
    )
  }

  async function guardar(n) {
    setGuardando(n.id)
    setAviso('')
    const { data } = await supabase.rpc('res_admin_actualizar_negocio', {
      p_negocio: n.id,
      p_activo: n.activo,
      p_plan_vence: n.plan_vence || null,
    })
    setGuardando(null)
    if (data?.ok) {
      setAviso(`${n.nombre} actualizado`)
      cargar()
    }
  }

  if (estado === 'cargando') {
    return <main className="pagina centrado">Cargando…</main>
  }

  const ESTADOS = {
    suspendido: 'Suspendido',
    vencido: 'Plan vencido',
    vigente: 'Vigente',
    sin_plan: 'Sin plan',
  }

  const estadoNegocio = (n) => {
    if (!n.activo) return 'suspendido'
    if (n.plan_vence && n.plan_vence < hoy) return 'vencido'
    if (n.plan_vence) return 'vigente'
    return 'sin_plan'
  }

  return (
    <>
      <Topbar>
        <Link className="boton-secundario" to="/panel">
          Mi panel
        </Link>
      </Topbar>
      <main className="pagina pagina-panel">
        <header className="panel-cabecera">
          <div>
            <h1>
              <ShieldCheck size={26} style={{ verticalAlign: '-4px' }} />{' '}
              Administración
            </h1>
            <p className="subtitulo">
              Negocios registrados y control de suscripciones
            </p>
          </div>
        </header>

        {aviso && (
          <p className="aviso-ok">
            <Check size={15} /> {aviso}
          </p>
        )}

        {negocios.length === 0 ? (
          <Vacio
            icono={Store}
            texto="No hay negocios registrados todavía."
          />
        ) : (
          <div className="tarjeta tabla-admin-cont">
            <table className="tabla-admin">
              <thead>
                <tr>
                  <th>Negocio</th>
                  <th>Dueño</th>
                  <th>Vence el plan</th>
                  <th>Estado</th>
                  <th>Citas próximas</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {negocios.map((n) => (
                  <tr key={n.id} className={!n.activo ? 'fila-inactiva' : ''}>
                    <td>
                      <strong>{n.nombre}</strong>
                      <br />
                      <Link
                        to={`/agendar/${n.slug}`}
                        className="enlace"
                      >
                        /{n.slug}
                      </Link>
                    </td>
                    <td className="td-muted">{n.correo_propietario}</td>
                    <td>
                      <input
                        type="date"
                        value={n.plan_vence ?? ''}
                        onChange={(e) =>
                          editar(n.id, 'plan_vence', e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <span className={`estado estado-${estadoNegocio(n)}`}>
                        {ESTADOS[estadoNegocio(n)]}
                      </span>
                    </td>
                    <td className="td-centro">{n.citas_proximas}</td>
                    <td className="td-acciones">
                      <button
                        className={`enlace ${n.activo ? 'peligro' : ''}`}
                        onClick={() => editar(n.id, 'activo', !n.activo)}
                      >
                        {n.activo ? 'Suspender' : 'Reactivar'}
                      </button>
                      <button
                        className="boton-secundario"
                        disabled={guardando === n.id}
                        onClick={() => guardar(n)}
                      >
                        {guardando === n.id ? '…' : 'Guardar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="subtitulo tabla-nota">
              Al pasar la fecha del plan, la página pública del negocio deja
              de recibir reservas automáticamente. Sus citas ya agendadas y
              recordatorios no se tocan.
            </p>
          </div>
        )}
      </main>
      <Pie />
    </>
  )
}

export default Admin
