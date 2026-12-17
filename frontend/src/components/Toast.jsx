import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Undo2, X, XCircle } from 'lucide-react'
import { useI18n } from '../i18n'

const ToastContext = createContext(() => {})
const delay = 8000

function RemovalToast({ item, cancel, commit }) {
  const { t } = useI18n()
  const [seconds, setSeconds] = useState(delay / 1000)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((item.deadline - Date.now()) / 1000))), 1000)
    return () => clearInterval(timer)
  }, [item.deadline])

  return <div className="removal-toast">
    <div className="removal-timer" aria-hidden="true">
      <svg viewBox="0 0 44 44" fill="none" strokeWidth="3">
        <circle cx="22" cy="22" r="20" stroke="currentColor" opacity=".16" />
        <circle cx="22" cy="22" r="20" stroke="currentColor" strokeLinecap="round" pathLength="1"
          strokeDasharray="1" style={{ animationDuration: delay + 'ms' }} />
      </svg>
      {seconds}
    </div>
    <div className="removal-copy">
      <strong title={item.message}>{item.message}</strong>
      <span>{t('undo.pending')}</span>
    </div>
    <div className="removal-actions">
      <button type="button" onClick={() => commit(item.id)}>{t('undo.apply')}</button>
      <button type="button" onClick={() => cancel(item.id)}><Undo2 size={17} />{t('undo.action')}</button>
    </div>
  </div>
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const { t } = useI18n()
  const pending = useRef(new Map())
  useEffect(() => () => {
    pending.current.forEach(({ timer, resolve }) => { clearTimeout(timer); resolve(false) })
    pending.current.clear()
  }, [])
  const toast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((items) => [...items, { id, message, type }])
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 3600)
  }, [])
  const defer = useCallback((message) => new Promise((resolve) => {
    const id = Date.now() + Math.random()
    const timer = window.setTimeout(() => {
      pending.current.delete(id)
      setToasts((items) => items.filter((item) => item.id !== id))
      resolve(true)
    }, delay)
    pending.current.set(id, { timer, resolve })
    setToasts((items) => [...items, { id, message, deadline: Date.now() + delay }])
  }), [])
  const cancel = (id) => {
    const action = pending.current.get(id)
    if (action) { clearTimeout(action.timer); action.resolve(false); pending.current.delete(id) }
    setToasts((items) => items.filter((item) => item.id !== id))
  }
  const commit = (id) => {
    const action = pending.current.get(id)
    if (action) { clearTimeout(action.timer); action.resolve(true); pending.current.delete(id) }
    setToasts((items) => items.filter((item) => item.id !== id))
  }
  const value = useMemo(() => Object.assign(toast, { defer }), [toast, defer])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((item) => item.deadline ? (
          <RemovalToast key={item.id} item={item} cancel={cancel} commit={commit} />
        ) : (
          <div className={`toast ${item.type}`} key={item.id}>
            {item.type === 'error' ? <XCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{item.message}</span>
            <button aria-label={t('toast.close')} onClick={() => cancel(item.id)}><X size={16} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
