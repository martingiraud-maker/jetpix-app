import { Link } from 'react-router-dom'
export function NotFound() {
  return <div className="wrap"><div className="empty stack"><h2>Page introuvable</h2><Link to="/app">Retour à l'accueil</Link></div></div>
}
