import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Discover from './pages/Discover'
import History from './pages/History'
import Library from './pages/Library'
import MediaDetail from './pages/MediaDetail'
import Stats from './pages/Stats'
import Upcoming from './pages/Upcoming'
import { useLocation } from './router'

export default function App() {
  const { pathname } = useLocation()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  let page = <Dashboard />
  if (['/library', '/library/favorites', '/library/current', '/library/watchlist', '/library/completed', '/library/dropped'].includes(normalizedPath)) page = <Library />
  else if (/^\/library\/\d+$/.test(normalizedPath)) page = <MediaDetail key={normalizedPath} />
  else if (normalizedPath === '/discover') page = <Discover />
  else if (normalizedPath === '/history') page = <History />
  else if (normalizedPath === '/upcoming') page = <Upcoming />
  else if (normalizedPath === '/stats') page = <Stats />
  return <Layout>{page}</Layout>
}
