import { useI18n } from '../i18n'

export function Loading({ rows = 5 }) {
  const { t } = useI18n()
  return (
    <div className="skeleton-grid" aria-label={t('loading')}>
      {Array.from({ length: rows }).map((_, index) => <div className="skeleton-card" key={index} />)}
    </div>
  )
}

export function ErrorState({ message, retry }) {
  const { t } = useI18n()
  return (
    <div className="empty-state">
      <div className="empty-icon">!</div>
      <h3>{t('error.title')}</h3>
      <p>{message}</p>
      {retry && <button className="button secondary" onClick={retry}>{t('error.retry')}</button>}
    </div>
  )
}
