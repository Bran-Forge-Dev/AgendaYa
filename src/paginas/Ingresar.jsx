import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { tieneAccesoAgendaya } from '../lib/sesion'
import { LogoMark } from '../componentes/Marca'

function Ingresar() {
  const navegar = useNavigate()
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setCargando(true)
    setError('')

    const { data, error: errorAuth } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena,
    })

    if (errorAuth) {
      setError('Correo o contraseña incorrectos')
      setCargando(false)
      return
    }

    if (!tieneAccesoAgendaya(data.user)) {
      await supabase.auth.signOut()
      setError('Esta cuenta no pertenece a AgendaYa')
      setCargando(false)
      return
    }

    navegar('/panel')
  }

  return (
    <main className="pagina centrado">
      <Link to="/" className="marca" style={{ marginBottom: '1.5rem' }}>
        <LogoMark size={40} />
      </Link>
      <h1>Ingresar</h1>
      <p className="subtitulo">Panel de tu negocio</p>
      <form
        onSubmit={entrar}
        className="formulario tarjeta"
        style={{ textAlign: 'left', marginTop: '1.75rem' }}
      >
        <label>
          Correo
          <input
            type="email"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            required
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="subtitulo" style={{ marginTop: '1.5rem' }}>
        <Link to="/">
          <ArrowLeft size={13} style={{ verticalAlign: '-2px' }} /> Volver al
          inicio
        </Link>
      </p>
    </main>
  )
}

export default Ingresar
