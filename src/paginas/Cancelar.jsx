import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarDays, CalendarX, Check, Link as LinkIcon } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fechaLegible, horaLegible } from '../lib/tiempo'
import ModalConfirmar from '../componentes/ModalConfirmar'
import Topbar from '../componentes/Topbar'
import Pie from '../componentes/Pie'
import Vacio from '../componentes/Vacio'

function Cancelar() {
  const { token } = useParams()
  const [cita, setCita] = useState(null)
  const [estado, setEstado] = useState('cargando')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let activo = true
    supabase
      .rpc('res_cita_publica', { p_token: token })
      .then(({ data }) => {
        if (!activo) return
        if (data?.ok) {
          setCita(data)
          setEstado('lista')
        } else {
          setEstado('no_encontrada')
        }
      })
    return () => {
      activo = false
    }
  }, [token])

  async function cancelar() {
    setEnviando(true)
    const { data } = await supabase.rpc('res_cancelar_cita_publica', {
      p_token: token,
    })
    setEnviando(false)
    setConfirmando(false)
    setEstado(data?.ok ? 'cancelada' : 'no_cancelable')
  }

  if (estado === 'cargando') {
    return <main className="pagina centrado">Cargando…</main>
  }

  if (estado === 'no_encontrada') {
    return (
      <>
        <Topbar />
        <main className="pagina centrado">
          <Vacio
            icono={LinkIcon}
            texto="Esta liga de cancelación no existe o ya no está disponible."
          />
        </main>
        <Pie />
      </>
    )
  }

  if (estado === 'cancelada') {
    return (
      <>
        <Topbar />
        <main className="pagina">
          <div className="tarjeta confirmacion">
            <div className="palomita">
              <Check size={26} strokeWidth={3} />
            </div>
            <h1>Cita cancelada</h1>
            <p className="subtitulo">
              Tu cita en {cita.negocio} fue cancelada y el horario quedó
              libre.
            </p>
          </div>
        </main>
        <Pie />
      </>
    )
  }

  if (estado === 'no_cancelable' || (estado === 'lista' && !cita.cancelable)) {
    return (
      <>
        <Topbar />
        <main className="pagina centrado">
          <Vacio
            icono={CalendarX}
            texto={`Esta cita ya no se puede cancelar: ya fue cancelada, ya pasó o cambió de estado. Si necesitas ayuda, contacta a ${cita.negocio}.`}
          />
        </main>
        <Pie />
      </>
    )
  }

  return (
    <>
      <Topbar />
      <main className="pagina">
        <div className="tarjeta">
          <h1>Cancelar cita</h1>
          <p className="subtitulo">
            Vas a cancelar tu cita en <strong>{cita.negocio}</strong>:
          </p>
          <p className="resumen-chip">
            <CalendarDays size={14} /> {cita.servicio} ·{' '}
            {fechaLegible(cita.inicia_en, cita.zona_horaria)} ·{' '}
            {horaLegible(cita.inicia_en, cita.zona_horaria)}
          </p>
          <button
            className="boton-peligro boton-bloque"
            onClick={() => setConfirmando(true)}
          >
            Cancelar mi cita
          </button>
        </div>
      </main>
      <Pie />

      {confirmando && (
        <ModalConfirmar
          titulo="¿Seguro?"
          mensaje="Al cancelar, el horario queda libre de inmediato y otra persona podrá apartarlo."
          textoConfirmar="Sí, cancelar"
          peligro
          ocupado={enviando}
          onConfirmar={cancelar}
          onCerrar={() => setConfirmando(false)}
        />
      )}
    </>
  )
}

export default Cancelar
