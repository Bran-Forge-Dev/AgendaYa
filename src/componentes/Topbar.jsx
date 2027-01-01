import Marca from './Marca'

function Topbar({ children }) {
  return (
    <header className="topbar">
      <Marca />
      <div className="topbar-acciones">{children}</div>
    </header>
  )
}

export default Topbar
