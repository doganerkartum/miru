import { Check, Clock3, Play, Star } from 'lucide-react'
import { Link } from '../router'
import { STATUS_LABELS, TYPE_LABELS } from '../constants'
import Poster from './Poster'

export default function MediaCard({ item, onStatus }) {
  return (
    <article className="media-card">
      <Link to={`/library/${item.id}`} className="poster-link" aria-label={`${item.title} detayları`}>
        <Poster src={item.poster_url} alt={item.title} className="media-poster" />
        <span className={`type-pill ${item.media_type}`}>{TYPE_LABELS[item.media_type]}</span>
        {item.watch.rating && <span className="rating-pill"><Star size={13} fill="currentColor" /> {item.watch.rating}</span>}
        <div className="poster-overlay"><Play size={22} fill="currentColor" /></div>
      </Link>
      <div className="media-card-body">
        <Link to={`/library/${item.id}`}><h3>{item.title}</h3></Link>
        <div className="media-meta">
          <span>{item.release_date?.slice(0, 4) || '—'}</span>
          <span>•</span>
          <span className={`status-text ${item.watch.status}`}>
            {item.watch.status === 'completed' ? <Check size={13} /> : <Clock3 size={13} />}
            {STATUS_LABELS[item.watch.status]}
          </span>
        </div>
        {item.media_type !== 'movie' && (
          <div className="progress-wrap" title={`${item.watched_episodes}/${item.total_episodes} bölüm`}>
            <div className="progress-label"><span>{item.watched_episodes} / {item.total_episodes} bölüm</span><strong>%{item.progress_percent}</strong></div>
            <div className="progress-track"><span style={{ width: `${item.progress_percent}%` }} /></div>
          </div>
        )}
        {onStatus && (
          <select className="card-status" value={item.watch.status} onChange={(event) => onStatus(item.id, event.target.value)} aria-label={`${item.title} durumunu değiştir`}>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        )}
      </div>
    </article>
  )
}
