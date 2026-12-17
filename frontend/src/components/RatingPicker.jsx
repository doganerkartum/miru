import { Star, X } from 'lucide-react'
import { useI18n } from '../i18n'

export default function RatingPicker({ value, disabled, onChange, compact = false, label }) {
  const { t } = useI18n()
  const hasRating = value != null
  const fractional = hasRating && !Number.isInteger(Number(value))
  return (
    <div className={compact ? 'episode-rating rating-picker' : 'rating-field rating-picker'}>
      <Star size={18} aria-hidden="true" />
      {!compact && <span>{t('detail.myRating')}</span>}
      <select aria-label={label || t('detail.myRating')} value={value ?? ''} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))}>
        <option value="" disabled>—</option>
        {fractional && <option value={value}>{value}</option>}
        {Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => <option key={rating} value={rating}>{rating}</option>)}
      </select>
      {!compact && <b>/ 10</b>}
      <button type="button" className="rating-clear" aria-label={t('detail.clearRating')} title={t('detail.clearRating')} disabled={disabled || !hasRating} onClick={() => onChange(null)}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
