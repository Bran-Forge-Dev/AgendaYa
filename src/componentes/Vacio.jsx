function Vacio({ icono: Icono, texto }) {
  return (
    <div className="vacio">
      <Icono size={36} strokeWidth={1.25} aria-hidden="true" />
      <p>{texto}</p>
    </div>
  )
}

export default Vacio
