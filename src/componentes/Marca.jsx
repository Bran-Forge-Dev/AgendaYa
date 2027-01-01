import { Link } from 'react-router-dom'

export function LogoMark({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="logo-mark"
    >
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#4f46e5" />
      <rect x="12" y="14" width="24" height="22" rx="4" fill="#fff" />
      <rect x="12" y="14" width="24" height="7" rx="3.5" fill="#c7d2fe" />
      <path
        d="M18 27.5l4.5 4.5 7.5-8"
        stroke="#4f46e5"
        strokeWidth="3.2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Marca({ enlace = true }) {
  const contenido = (
    <>
      <LogoMark />
      <span className="marca-texto">
        Agenda<em>Ya</em>
      </span>
    </>
  )

  return enlace ? (
    <Link to="/" className="marca" aria-label="AgendaYa — inicio">
      {contenido}
    </Link>
  ) : (
    <span className="marca">{contenido}</span>
  )
}

export default Marca
