import { Link } from 'react-router-dom'
import { CalendarCheck, Link2, Mail, Zap, ArrowRight } from 'lucide-react'
import Topbar from '../componentes/Topbar'
import Pie from '../componentes/Pie'
import { LogoMark } from '../componentes/Marca'

const VENTAJAS = [
  {
    icono: Link2,
    titulo: 'Sin cuentas ni apps',
    texto: 'Tus clientes agendan desde tu link o QR, sin registrarse.',
  },
  {
    icono: Zap,
    titulo: 'Horarios en vivo',
    texto: 'La disponibilidad se actualiza al instante para todos.',
  },
  {
    icono: Mail,
    titulo: 'Correos automáticos',
    texto: 'Confirmación, recordatorio y aviso de cancelación solos.',
  },
  {
    icono: CalendarCheck,
    titulo: 'Tu calendario',
    texto: 'Panel con las citas del día y cancelación en un clic.',
  },
]

function Inicio() {
  return (
    <>
      <Topbar>
        <Link className="boton-secundario" to="/ingresar">
          Ingresar
        </Link>
      </Topbar>

      <main className="landing">
        <section className="hero">
          <div className="logo-hero">
            <LogoMark size={44} />
          </div>
          <h1 className="logo-marca">
            Agenda<em>Ya</em>
          </h1>
          <p className="hero-tagline">
            Tus clientes agendan solos. Tú solo llegas.
          </p>
          <p className="hero-texto">
            Página de reservas para tu negocio con horarios en vivo,
            confirmaciones por correo y panel con tu calendario.
          </p>
          <div className="hero-acciones">
            <Link className="cta-primario" to="/planes">
              Ver información del plan
              <ArrowRight size={17} />
            </Link>
          </div>
        </section>

        <section className="ventajas">
          {VENTAJAS.map((v) => (
            <article key={v.titulo} className="ventaja">
              <div className="icono-ventaja">
                <v.icono size={20} />
              </div>
              <h3>{v.titulo}</h3>
              <p>{v.texto}</p>
            </article>
          ))}
        </section>
      </main>
      <Pie />
    </>
  )
}

export default Inicio
