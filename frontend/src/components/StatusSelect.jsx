import { useI18n } from '../i18n'

export default function StatusSelect({ value, onChange, compact = false }) {
  const { statusLabels, t } = useI18n()
  return (
    <select className={`status-select ${compact ? 'compact' : ''}`} value={value} onChange={(event) => onChange(event.target.value)} aria-label={t('status.aria')}>
      {Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}
    </select>
  )
}
