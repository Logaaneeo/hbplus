import { useEffect, useMemo, useRef, useState } from 'react'
import NetworkSketch from '../../components/sketches/Network.jsx'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import { supabase } from '../../services/supabase/client.js'

const CATEGORIES = [
  { id: 'Tous', label: 'Tous', color: 'var(--hb-text-strong)', bg: 'var(--hb-surface-soft)' },
  { id: 'Professionnel', label: 'Professionnel', color: '#0E7C7B', bg: '#E0F5F4' },
  { id: 'Mentor', label: 'Mentor', color: '#AA3BFF', bg: 'var(--hb-accent-soft)' },
  { id: 'Famille', label: 'Famille', color: '#D4A017', bg: 'rgba(212,160,23,.12)' },
  { id: 'Amis', label: 'Amis', color: '#3563E9', bg: 'rgba(53,99,233,.10)' },
  { id: 'Autre', label: 'Autre', color: 'var(--hb-text-muted)', bg: 'var(--hb-surface-soft)' },
]

function getCategory(category) {
  return CATEGORIES.find((item) => item.id === category) || CATEGORIES[CATEGORIES.length - 1]
}

function getInitials(contact) {
  const first = contact.prenom?.[0] || ''
  const last = contact.nom?.[0] || ''
  const fallback = contact.email?.[0] || '?'
  return `${first}${last}`.trim().toUpperCase() || fallback.toUpperCase()
}

function nowLabel() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function ContactFormSheet({ open, onClose, onCreate, projets, nouveauContact, setNouveauContact, creation }) {
  if (!open) return null
  return (
    <div className="hb-network-overlay">
      <div className="hb-contact-sheet">
        <div className="hb-contact-sheet-head">
          <div>
            <p className="hb-kicker">Création</p>
            <h2>Nouveau contact</h2>
          </div>
          <button type="button" onClick={onClose}>×</button>
        </div>
        <div className="hb-contact-form">
          <div className="hb-contact-form-grid">
            <label>
              Prénom
              <input value={nouveauContact.prenom} onChange={(e) => setNouveauContact((c) => ({ ...c, prenom: e.target.value }))} placeholder="Prénom" autoFocus />
            </label>
            <label>
              Nom
              <input value={nouveauContact.nom} onChange={(e) => setNouveauContact((c) => ({ ...c, nom: e.target.value }))} placeholder="Nom" />
            </label>
          </div>
          <label>
            Catégorie
            <select value={nouveauContact.categorie} onChange={(e) => setNouveauContact((c) => ({ ...c, categorie: e.target.value }))}>
              {CATEGORIES.filter((item) => item.id !== 'Tous').map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
          </label>
          <div className="hb-contact-form-grid">
            <label>
              Email
              <input type="email" value={nouveauContact.email} onChange={(e) => setNouveauContact((c) => ({ ...c, email: e.target.value }))} placeholder="email@exemple.fr" />
            </label>
            <label>
              Téléphone
              <input value={nouveauContact.telephone} onChange={(e) => setNouveauContact((c) => ({ ...c, telephone: e.target.value }))} placeholder="06..." />
            </label>
          </div>
          <label>
            Projet lié
            <select value={nouveauContact.projet_lie || ''} onChange={(e) => setNouveauContact((c) => ({ ...c, projet_lie: e.target.value || null }))}>
              <option value="">Aucun projet</option>
              {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </label>
          <label>
            Notes
            <textarea value={nouveauContact.notes} onChange={(e) => setNouveauContact((c) => ({ ...c, notes: e.target.value }))} placeholder="Contexte, relation, prochaine relance..." rows={4} />
          </label>
        </div>
        <div className="hb-contact-sheet-actions">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={onCreate} disabled={!nouveauContact.prenom.trim() || creation}>
            {creation ? 'Création...' : 'Créer le contact'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function FicheContact({ contactInitial, projets, onRetour, onUpdated, onDeleted, onOuvrirFicheContact, onFermerFicheContact }) {
  const [contact, setContact] = useState(contactInitial)
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)
  const saveTimer = useRef(null)

  useEffect(() => {
    onOuvrirFicheContact?.()
    return () => {
      onFermerFicheContact?.()
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  function updateField(field, value) {
    const next = { ...contact, [field]: value }
    setContact(next)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => saveContact(next), 1500)
  }

  async function saveContact(nextContact = contact) {
    setSaving(true)
    const { error } = await supabase.from('contacts').update({
      prenom: nextContact.prenom,
      nom: nextContact.nom,
      categorie: nextContact.categorie,
      email: nextContact.email,
      telephone: nextContact.telephone,
      notes: nextContact.notes,
      projet_lie: nextContact.projet_lie || null,
      derniere_prise_contact: nextContact.derniere_prise_contact || null,
    }).eq('id', nextContact.id)
    if (error) { console.error('Erreur sauvegarde contact :', error) }
    else { setLastSaved(nowLabel()); onUpdated?.(nextContact) }
    setSaving(false)
  }

  async function markContacted() {
    const timestamp = new Date().toISOString()
    const next = { ...contact, derniere_prise_contact: timestamp }
    setContact(next)
    await saveContact(next)
  }

  async function deleteContact() {
    const ok = window.confirm('Supprimer ce contact ?')
    if (!ok) return
    const { error } = await supabase.from('contacts').delete().eq('id', contact.id)
    if (error) { console.error('Erreur suppression contact :', error); return }
    onDeleted?.(contact.id)
    onRetour()
  }

  const category = getCategory(contact.categorie)
  const linkedProject = projets.find((p) => p.id === contact.projet_lie)

  return (
    <main className="hb-feature-page hb-contact-detail-page">
      <div className="hb-contact-detail-topbar">
        <button className="hb-contact-back" type="button" onClick={onRetour}>← Réseau</button>
        <div className="hb-contact-save-status">
          {saving ? 'Sauvegarde...' : lastSaved ? `Sauvegardé à ${lastSaved}` : 'Autosave actif'}
        </div>
        <Button variant="secondary" onClick={() => saveContact()}>Enregistrer</Button>
      </div>

      <section className="hb-contact-hero-new">
        <div className="hb-contact-avatar hb-contact-avatar-large" style={{ color: category.color, background: category.bg }}>
          {getInitials(contact)}
        </div>
        <div className="hb-contact-hero-info">
          <div className="hb-contact-title-grid">
            <input value={contact.prenom || ''} onChange={(e) => updateField('prenom', e.target.value)} placeholder="Prénom" />
            <input value={contact.nom || ''} onChange={(e) => updateField('nom', e.target.value)} placeholder="Nom" />
          </div>
          <div className="hb-contact-hero-meta">
            <span className="hb-contact-category-badge" style={{ color: category.color, background: category.bg }}>
              {contact.categorie || 'Autre'}
            </span>
            {contact.derniere_prise_contact && (
              <span className="hb-contact-last-touch">
                Dernier contact : {new Date(contact.derniere_prise_contact).toLocaleDateString('fr-FR')}
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="hb-contact-layout-new">
        <Card className="hb-contact-left-card">
          <p className="hb-panel-label">Coordonnées</p>
          <div className="hb-contact-edit-grid">
            <label>
              Catégorie
              <select value={contact.categorie || 'Autre'} onChange={(e) => updateField('categorie', e.target.value)}>
                {CATEGORIES.filter((item) => item.id !== 'Tous').map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </label>
            <label>
              Email
              <input type="email" value={contact.email || ''} onChange={(e) => updateField('email', e.target.value)} placeholder="email@exemple.fr" />
            </label>
            <label>
              Téléphone
              <input value={contact.telephone || ''} onChange={(e) => updateField('telephone', e.target.value)} placeholder="06..." />
            </label>
            <label>
              Projet lié
              <select value={contact.projet_lie || ''} onChange={(e) => updateField('projet_lie', e.target.value || null)}>
                <option value="">Aucun projet</option>
                {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
          </div>
          <p className="hb-panel-label" style={{ marginTop: 24 }}>Actions rapides</p>
          <div className="hb-contact-action-buttons">
            <a className={`hb-contact-action-btn ${!contact.email ? 'is-disabled' : ''}`} href={contact.email ? `mailto:${contact.email}` : undefined}>
              ✉ Email
            </a>
            <a className={`hb-contact-action-btn ${!contact.telephone ? 'is-disabled' : ''}`} href={contact.telephone ? `tel:${contact.telephone}` : undefined}>
              📞 Appel
            </a>
            <button type="button" className="hb-contact-action-btn" onClick={markContacted}>
              ✓ Marquer contacté
            </button>
          </div>
        </Card>

        <Card className="hb-contact-notes-card-new">
          <p className="hb-panel-label">Mémoire relationnelle</p>
          <h2>Notes</h2>
          <textarea
            value={contact.notes || ''}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Contexte, sujet à aborder, historique de la relation..."
            rows={14}
          />
        </Card>

        <div className="hb-contact-right-col">
          {linkedProject && (
            <Card>
              <p className="hb-panel-label">Projet lié</p>
              <h2>{linkedProject.nom}</h2>
              <p style={{ color: 'var(--hb-text-muted)', fontSize: '0.88rem', marginTop: 8 }}>{linkedProject.statut}</p>
            </Card>
          )}
          <button type="button" className="hb-contact-delete-btn" onClick={deleteContact}>
            Supprimer ce contact
          </button>
        </div>
      </section>
    </main>
  )
}

export default function ReseauPage({ user, onOuvrirFicheContact, onFermerFicheContact }) {
  const [contacts, setContacts] = useState([])
  const [projets, setProjets] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('Tous')
  const [query, setQuery] = useState('')
  const [selectedContact, setSelectedContact] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [creation, setCreation] = useState(false)
  const [nouveauContact, setNouveauContact] = useState({
    prenom: '', nom: '', categorie: 'Professionnel', email: '', telephone: '', notes: '', projet_lie: null,
  })

  useEffect(() => { loadAll() }, [user?.id])

  async function loadAll() {
    if (!user?.id) return
    setLoading(true)
    const [{ data: contactData, error: contactError }, { data: projectData, error: projectError }] = await Promise.all([
      supabase.from('contacts').select('*').eq('utilisateur_id', user.id).order('prenom', { ascending: true }),
      supabase.from('projets').select('id, nom, statut, archive').eq('utilisateur_id', user.id).eq('archive', false).neq('statut', 'Terminé').order('nom', { ascending: true }),
    ])
    if (contactError) console.error('Erreur contacts :', contactError)
    if (projectError) console.error('Erreur projets :', projectError)
    setContacts(contactData || [])
    setProjets(projectData || [])
    setLoading(false)
  }

  async function createContact() {
    if (!nouveauContact.prenom.trim()) return
    setCreation(true)
    const { data, error } = await supabase.from('contacts').insert({
      utilisateur_id: user.id,
      prenom: nouveauContact.prenom.trim(),
      nom: nouveauContact.nom.trim(),
      categorie: nouveauContact.categorie,
      email: nouveauContact.email.trim(),
      telephone: nouveauContact.telephone.trim(),
      notes: nouveauContact.notes.trim(),
      projet_lie: nouveauContact.projet_lie || null,
    }).select().single()
    if (error) { console.error('Erreur création contact :', error); setCreation(false); return }
    setContacts((current) => [...current, data])
    setNouveauContact({ prenom: '', nom: '', categorie: 'Professionnel', email: '', telephone: '', notes: '', projet_lie: null })
    setSheetOpen(false)
    setCreation(false)
  }

  const counts = useMemo(() => {
    const base = { Tous: contacts.length }
    CATEGORIES.filter((item) => item.id !== 'Tous').forEach((cat) => {
      base[cat.id] = contacts.filter((c) => c.categorie === cat.id).length
    })
    return base
  }, [contacts])

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return contacts.filter((contact) => {
      const matchCategory = selectedCategory === 'Tous' || contact.categorie === selectedCategory
      const fullText = `${contact.prenom || ''} ${contact.nom || ''} ${contact.email || ''}`.toLowerCase()
      const matchQuery = !normalized || fullText.includes(normalized)
      return matchCategory && matchQuery
    })
  }, [contacts, selectedCategory, query])

  const contactsWithProject = contacts.filter((c) => c.projet_lie).length

  if (selectedContact) {
    return (
      <FicheContact
        contactInitial={selectedContact}
        projets={projets}
        onRetour={() => setSelectedContact(null)}
        onOuvrirFicheContact={onOuvrirFicheContact}
        onFermerFicheContact={onFermerFicheContact}
        onUpdated={(updated) => {
          setContacts((current) => current.map((c) => (c.id === updated.id ? updated : c)))
          setSelectedContact(updated)
        }}
        onDeleted={(id) => setContacts((current) => current.filter((c) => c.id !== id))}
      />
    )
  }

  return (
    <main className="hb-feature-page hb-network-page">
      <PageHeader
        kicker="Réseau"
        title="Ton cercle d'opportunités."
        description="Contacts, partenaires, mentors et relations utiles restent au même endroit, reliés à tes projets quand c'est pertinent."
        action={<Button variant="primary" onClick={() => setSheetOpen(true)}>Nouveau contact</Button>}
      />

      <section className="hb-network-stats">
        <Card>
          <p className="hb-panel-label">Contacts</p>
          <h2>{contacts.length}</h2>
          <p>Total dans ton réseau.</p>
        </Card>
        <Card>
          <p className="hb-panel-label">Liés aux projets</p>
          <h2>{contactsWithProject}</h2>
          <p>Relations rattachées à un projet actif.</p>
        </Card>
        <Card>
          <p className="hb-panel-label">Projets actifs</p>
          <h2>{projets.length}</h2>
          <p>Disponibles pour les liaisons.</p>
        </Card>
      </section>

      <section className="hb-network-toolbar">
        <div className="hb-network-filters">
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className={selectedCategory === category.id ? 'is-active' : ''}
              onClick={() => setSelectedCategory(category.id)}
              style={{ '--category-color': category.color, '--category-bg': category.bg }}
            >
              <span>{category.label}</span>
              <strong>{counts[category.id] || 0}</strong>
            </button>
          ))}
        </div>
        <div className="hb-network-search">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher..." />
        </div>
      </section>

      <div className="hb-network-grid-section">
        {loading ? (
          <div className="hb-loading">Chargement...</div>
        ) : filteredContacts.length === 0 ? (
          <EmptyState
            sketch={<NetworkSketch />}
            title="Aucun contact trouvé."
            description="Ajoute un premier contact ou modifie ta recherche."
            actionLabel="Créer un contact"
            onAction={() => setSheetOpen(true)}
          />
        ) : (
          <div className="hb-network-grid">
            {filteredContacts.map((contact) => {
              const category = getCategory(contact.categorie)
              return (
                <button key={contact.id} className="hb-contact-card" type="button" onClick={() => setSelectedContact(contact)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span className="hb-contact-avatar" style={{ color: category.color, background: category.bg }}>
                      {getInitials(contact)}
                    </span>
                    {contact.projet_lie && <span className="hb-contact-project-dot" title="Projet lié" />}
                  </div>
                  <span className="hb-contact-card-content">
                    <strong>{contact.prenom} {contact.nom}</strong>
                    <small style={{ color: category.color }}>{contact.categorie || 'Autre'}</small>
                    {contact.email && <em>{contact.email}</em>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <ContactFormSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onCreate={createContact}
        projets={projets}
        nouveauContact={nouveauContact}
        setNouveauContact={setNouveauContact}
        creation={creation}
      />
    </main>
  )
}