import { STATUS_OPTIONS } from '../constants'

export default function StatusSelect({ value, onChange, compact = false }) {
  return (
    <select className={`status-select ${compact ? 'compact' : ''}`} value={value} onChange={(event) => onChange(event.target.value)} aria-label="İzleme durumu">
      {STATUS_OPTIONS.map(([status, label]) => <option value={status} key={status}>{label}</option>)}
    </select>
  )
}

