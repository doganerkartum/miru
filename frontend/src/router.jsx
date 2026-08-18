import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const RouterContext = createContext(null)

function readLocation() {
  return { pathname: window.location.pathname, search: window.location.search, hash: window.location.hash }
}

export function BrowserRouter({ children }) {
  const [location, setLocation] = useState(readLocation)
  useEffect(() => {
    const update = () => setLocation(readLocation())
    window.addEventListener('popstate', update)
    window.addEventListener('watchtrack:navigate', update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener('watchtrack:navigate', update)
    }
  }, [])
  const value = useMemo(() => ({
    location,
    navigate: (to, { replace = false } = {}) => {
      replace ? window.history.replaceState({}, '', to) : window.history.pushState({}, '', to)
      window.dispatchEvent(new Event('watchtrack:navigate'))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  }), [location])
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
}

export function Link({ to, onClick, children, ...props }) {
  const { navigate } = useContext(RouterContext)
  return <a href={to} {...props} onClick={(event) => {
    onClick?.(event)
    if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault()
      navigate(to)
    }
  }}>{children}</a>
}

export function NavLink({ to, end = false, className, children, ...props }) {
  const { location } = useContext(RouterContext)
  const isActive = end ? location.pathname === to : location.pathname === to || location.pathname.startsWith(`${to}/`)
  return <Link to={to} className={typeof className === 'function' ? className({ isActive }) : className} {...props}>{children}</Link>
}

export function useLocation() {
  return useContext(RouterContext).location
}

export function useNavigate() {
  return useContext(RouterContext).navigate
}

export function useParams() {
  const { pathname } = useLocation()
  return { id: pathname.match(/^\/library\/(\d+)\/?$/)?.[1] }
}

export function useSearchParams() {
  const { location, navigate } = useContext(RouterContext)
  const params = useMemo(() => new URLSearchParams(location.search), [location.search])
  const setParams = (next) => {
    const value = typeof next === 'function' ? next(new URLSearchParams(params)) : next
    const search = value.toString()
    navigate(`${location.pathname}${search ? `?${search}` : ''}`)
  }
  return [params, setParams]
}

