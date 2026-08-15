import { useEffect, useMemo, useState } from 'react'

const DEFAULT_COMMANDS = [
 { id: 'dashboard', label: 'Aller à Aujourd’hui', page: 'dashboard' },
 { id: 'decharge', label: 'Faire une décharge mentale', page: 'decharge' },
 { id: 'projets', label: 'Ouvrir mes projets', page: 'projets' },
 { id: 'planning', label: 'Ouvrir le planning', page: 'planning' },
 { id: 'settings', label: 'Ouvrir les réglages', page: 'settings' },
]

export default function CommandPalette({
 open,
 onClose,
 onNavigate,
 commands = DEFAULT_COMMANDS,
}) {
 const [query, setQuery] = useState('')

 const filteredCommands = useMemo(() => {
 return commands.filter((command) =>
 command.label.toLowerCase().includes(query.toLowerCase()),
 )
 }, [commands, query])

 useEffect(() => {
 if (!open) return

 function handleKeyDown(event) {
 if (event.key === 'Escape') {
 onClose?.()
 }
 }

 window.addEventListener('keydown', handleKeyDown)
 return () => window.removeEventListener('keydown', handleKeyDown)
 }, [open, onClose])

 if (!open) return null

 function handleCommand(command) {
 onNavigate?.(command.page)
 setQuery('')
 onClose?.()
 }

 return (
 <div className="hb-command-backdrop" onMouseDown={onClose}>
 <section
 className="hb-command"
 role="dialog"
 aria-modal="true"
 onMouseDown={(event) => event.stopPropagation()}
 >
 <input
 autoFocus
 className="hb-command-input"
 value={query}
 onChange={(event) => setQuery(event.target.value)}
 placeholder="Chercher une action..."
 />

 <div className="hb-command-list">
 {filteredCommands.map((command) => (
 <button
 key={command.id}
 className="hb-command-item"
 onClick={() => handleCommand(command)}
 >
 <span>{command.label}</span>
 <kbd>Entrée</kbd>
 </button>
 ))}

 {filteredCommands.length === 0 && (
 <p className="hb-command-empty">Aucune action trouvée.</p>
 )}
 </div>
 </section>
 </div>
 )
}