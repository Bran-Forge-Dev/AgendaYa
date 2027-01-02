import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarDays,
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { tieneAccesoAgendaya, esAdminAgendaya } from '../lib/sesion'
import { fechaHoraEnZona, horaLegible } from '../lib/tiempo'
import ModalConfirmar from '../componentes/ModalConfirmar'
import EnlacePublico from '../componentes/EnlacePublico'
import Topbar from '../componentes/Topbar'
import Pie from '../componentes/Pie'
import Vacio from '../componentes/Vacio'

const DIAS = [
  'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado',
]
const DIAS_CORTOS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

function Panel() {
  const navegar = useNavigate()
  const [usuario, setUsuario] = useState(null)
  const [negocio, setNegocio] = useState(null)
  const [estado, setEstado] = useState('cargando')

  const [mes, setMes] = useState('')
  const [hoy, setHoy] = useState('')
  const [ahora, setAhora] = useState('')
  const [diaSel, setDiaSel] = useState('')
  const [citasMes, setCitasMes] = useState([])
  const [cancelando, setCancelando] = useState(null)
  const [ocupadoModal, setOcupadoModal] = useState(false)

  const cargarCitas = useCallback(async (negocioId, mesStr) => {
    const [anio, m] = mesStr.split('-').map(Number)
    const inicio = `${mesStr}-01`
    const fin =
      m === 12
        ? `${anio + 1}-01-01`
        : `${anio}-${String(m + 1).padStart(2, '0')}-01`

    const { data } = await supabase
      .from('res_citas')
      .select(
        'id, fecha_local, inicia_en, termina_en, cliente_nombre, cliente_telefono, estado, res_servicios(nombre)'
      )
      .eq('negocio_id', negocioId)
      .gte('fecha_local', inicio)
      .lt('fecha_local', fin)
      .order('inicia_en')

    setCitasMes(data ?? [])
  }, [])

  useEffect(() => {
    async function cargar() {
      const { data: sesion } = await supabase.auth.getSession()
      const user = sesion.session?.user
      if (!user || !tieneAccesoAgendaya(user)) {
        navegar('/ingresar')
        return
      }
      setUsuario(user)

      const { data: negocios, error } = await supabase
        .from('res_negocios')
        .select('*, res_servicios(*), res_horarios(*)')

      if (error) {
        setEstado('error')
        return
      }
      if (!negocios?.length) {
        // Admin sin negocio propio va a su consola, no al onboarding.
        navegar(esAdminAgendaya(user) ? '/admin' : '/panel/configuracion')
        return
      }

      const neg = negocios[0]
      setNegocio(neg)

      const ahoraIso = new Date().toISOString()
      setAhora(ahoraIso)
      const fHoy = fechaHoraEnZona(ahoraIso, neg.zona_horaria).fecha
      setHoy(fHoy)
      setDiaSel(fHoy)
      const mesIni = fHoy.slice(0, 7)
      setMes(mesIni)
      await cargarCitas(neg.id, mesIni)
      setEstado('listo')
    }
    cargar()
  }, [navegar, cargarCitas])

  function cambiarMes(delta) {
    const [anio, m] = mes.split('-').map(Number)
    const nuevo = new Date(anio, m - 1 + delta, 1)
    const mesStr = `${nuevo.getFullYear()}-${String(nuevo.getMonth() + 1).padStart(2, '0')}`
    setMes(mesStr)
    cargarCitas(negocio.id, mesStr)
  }

  async function confirmarCancelacion() {
    setOcupadoModal(true)
    await supabase
      .from('res_citas')
      .update({ estado: 'cancelada', cancelada_por: 'negocio' })
      .eq('id', cancelando.id)
    setCancelando(null)
    setOcupadoModal(false)
    cargarCitas(negocio.id, mes)
  }

  async function marcarEstado(cita, nuevoEstado) {
    await supabase
      .from('res_citas')
      .update({ estado: nuevoEstado })
      .eq('id', cita.id)
    cargarCitas(negocio.id, mes)
  }

  async function salir() {
    await supabase.auth.signOut()
    navegar('/')
  }

  if (estado === 'cargando') {
    return <main className="pagina centrado">Cargando…</main>
  }
  if (estado === 'error') {
    return <main className="pagina centrado">No se pudo cargar tu negocio.</main>
  }

  // ----- Calendario del mes visible -----
  const [anioMes, numMes] = mes.split('-').map(Number)
  const primerDow = new Date(anioMes, numMes - 1, 1).getDay()
  const diasEnMes = new Date(anioMes, numMes, 0).getDate()
  const celdas = [
    ...Array(primerDow).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => i + 1),
  ]

  const conteoPorDia = citasMes.reduce((acc, c) => {
    if (c.estado === 'confirmada') {
      acc[c.fecha_local] = (acc[c.fecha_local] ?? 0) + 1
    }
    return acc
  }, {})

  const citasDelDia = citasMes.filter((c) => c.fecha_local === diaSel)
  const [yD, mD, dD] = diaSel.split('-').map(Number)
  const tituloDia = `${DIAS[new Date(yD, mD - 1, dD).getDay()]} ${dD} de ${MESES[mD - 1]}`

  const proximas = citasMes.filter(
    (c) => c.estado === 'confirmada' && c.inicia_en > ahora
  )
  const canceladasMes = citasMes.filter((c) => c.estado === 'cancelada')

  return (
    <>
      <Topbar>
        {esAdminAgendaya(usuario) && (
          <Link className="boton-secundario" to="/admin">
            <ShieldCheck size={15} /> Admin
          </Link>
        )}
        <Link className="boton-secundario" to="/panel/configuracion">
          <Settings size={15} /> Configuración
        </Link>
        <button onClick={salir}>Cerrar sesión</button>
      </Topbar>

      <main className="pagina pagina-panel">
        <header className="panel-cabecera">
          <div>
            <h1>{negocio.nombre}</h1>
            <p className="subtitulo">
              {usuario.email} ·{' '}
              <Link to={`/agendar/${negocio.slug}`}>Ver página pública</Link>
            </p>
          </div>
        </header>

        {(!negocio.activo ||
          (negocio.plan_vence && negocio.plan_vence < hoy)) && (
          <p className="aviso-warn aviso-banner">
            <AlertTriangle size={15} />
            {!negocio.activo
              ? 'Tu cuenta está suspendida — tu página pública no recibe reservas. Contacta a soporte.'
              : 'Tu plan venció — tu página pública ya no recibe reservas nuevas. Contacta a soporte para renovar.'}
          </p>
        )}

        <div className="stats">
          <div className="stat">
            <span className="icono-stat acento">
              <CalendarDays size={18} />
            </span>
            <div>
              <div className="numero">
                {citasMes.filter(
                  (c) => c.fecha_local === hoy && c.estado === 'confirmada'
                ).length}
              </div>
              <div className="etiqueta">Citas hoy</div>
            </div>
          </div>
          <div className="stat">
            <span className="icono-stat ok">
              <Check size={18} />
            </span>
            <div>
              <div className="numero">{proximas.length}</div>
              <div className="etiqueta">Próximas</div>
            </div>
          </div>
          <div className="stat">
            <span className="icono-stat error">
              <CalendarOff size={18} />
            </span>
            <div>
              <div className="numero">{canceladasMes.length}</div>
              <div className="etiqueta">Canceladas este mes</div>
            </div>
          </div>
        </div>

        <EnlacePublico slug={negocio.slug} />

        <div className="panel-grid">
          <section className="tarjeta calendario">
            <div className="tarjeta-cabecera">
              <h2>
                {MESES[numMes - 1]} {anioMes}
              </h2>
              <div className="nav-mes">
                <button className="enlace" onClick={() => cambiarMes(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <button className="enlace" onClick={() => cambiarMes(1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
            <div className="cal-grid">
              {DIAS_CORTOS.map((d) => (
                <span key={d} className="cal-dow">
                  {d}
                </span>
              ))}
              {celdas.map((dia, i) =>
                dia === null ? (
                  <span key={`v${i}`} />
                ) : (
                  <button
                    key={dia}
                    className={[
                      'cal-dia',
                      conteoPorDia[`${mes}-${String(dia).padStart(2, '0')}`]
                        ? 'con-citas'
                        : '',
                      `${mes}-${String(dia).padStart(2, '0')}` === hoy
                        ? 'hoy'
                        : '',
                      `${mes}-${String(dia).padStart(2, '0')}` === diaSel
                        ? 'sel'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() =>
                      setDiaSel(`${mes}-${String(dia).padStart(2, '0')}`)
                    }
                  >
                    {dia}
                    {conteoPorDia[`${mes}-${String(dia).padStart(2, '0')}`] && (
                      <span className="punto" />
                    )}
                  </button>
                )
              )}
            </div>
          </section>

          <section className="tarjeta">
            <h2>{tituloDia}</h2>
            {citasDelDia.length === 0 ? (
              <Vacio icono={CalendarOff} texto="Sin citas este día." />
            ) : (
              <ul className="lista-servicios">
                {citasDelDia.map((c) => (
                  <li key={c.id} className="cita">
                    <div className="cita-info">
                      <span className="hora">
                        {horaLegible(c.inicia_en, negocio.zona_horaria)}
                      </span>
                      <span className="cliente">
                        <User size={13} style={{ verticalAlign: '-1px' }} />{' '}
                        {c.cliente_nombre}
                      </span>
                      <span className="detalle">
                        {c.res_servicios?.nombre} ·{' '}
                        <Clock size={12} /> {horaLegible(c.termina_en, negocio.zona_horaria)} ·{' '}
                        <Phone size={12} /> {c.cliente_telefono}
                      </span>
                    </div>
                    <div className="cita-acciones">
                      <span className={`estado estado-${c.estado}`}>
                        {c.estado.replace('_', ' ')}
                      </span>
                      {c.estado === 'confirmada' && (
                        <>
                          {new Date(c.inicia_en).getTime() <=
                            new Date(ahora).getTime() && (
                            <>
                              <button
                                className="enlace"
                                onClick={() => marcarEstado(c, 'completada')}
                              >
                                Completada
                              </button>
                              <button
                                className="enlace"
                                onClick={() => marcarEstado(c, 'no_asistio')}
                              >
                                No asistió
                              </button>
                            </>
                          )}
                          <button
                            className="enlace peligro"
                            onClick={() => setCancelando(c)}
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
      <Pie />

      {cancelando && (
        <ModalConfirmar
          titulo="Cancelar cita"
          mensaje={`Se cancelará la cita de ${cancelando.cliente_nombre} (${cancelando.res_servicios?.nombre}) y el horario quedará libre de inmediato.`}
          textoConfirmar="Sí, cancelar cita"
          peligro
          ocupado={ocupadoModal}
          onConfirmar={confirmarCancelacion}
          onCerrar={() => setCancelando(null)}
        />
      )}
    </>
  )
}

export default Panel
