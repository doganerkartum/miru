export function Loading({ rows = 5 }) {
  return (
    <div className="skeleton-grid" aria-label="Yükleniyor">
      {Array.from({ length: rows }).map((_, index) => <div className="skeleton-card" key={index} />)}
    </div>
  )
}

export function ErrorState({ message, retry }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">!</div>
      <h3>Bir şeyler ters gitti</h3>
      <p>{message}</p>
      {retry && <button className="button secondary" onClick={retry}>Tekrar dene</button>}
    </div>
  )
}

