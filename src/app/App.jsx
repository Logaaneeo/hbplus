import Router from './Router.jsx'
import PrototypePage from '../features/prototype/PrototypePage.jsx'

export default function App() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('prototype') === '1') return <PrototypePage />
  return <Router />
}
