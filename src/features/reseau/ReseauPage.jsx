import { useEffect, useMemo, useRef, useState } from 'react'
import NetworkSketch from '../../components/sketches/Network.jsx'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import { supabase } from '../../services/supabase/client.js'
import { creerContact } from '../../services/contactService.js'
import { clearCRMNewFlagForContact } from '../crm/crmService.js'
import ContactFormSheet from './ContactFormSheet.jsx'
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
  }, [onOuvrirFicheContact, onFermerFicheContact])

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
      derniere_prise_contact: nextContact.derniere_prise_contact || null,
    }).eq('id', nextContact.id)
    if (error) {
      console.error('Erreur sauvegarde contact :', error)
      setSaving(false)
      return false
    }

    setLastSaved(nowLabel())
    onUpdated?.(nextContact)
    setSaving(false)
    return true
  }

  async function markContacted() {
    const timestamp = new Date().toISOString()
    const next = { ...contact, derniere_prise_contact: timestamp }

    setContact(next)

    const saved = await saveContact(next)

    if (!saved) {
      setContact(contact)
      return
    }

    await clearCRMNewFlagForContact(contact.id)

    try {
      window.dispatchEvent(
        new CustomEvent('hb:crm:update', {
          detail: {
            type: 'contacted',
            contactId: contact.id,
          },
        })
      )
    } catch {}
  }

  async function deleteContact() {
    const ok = window.confirm('Supprimer ce contact ?')
    if (!ok) return
    /*
     * Avant suppression du contact,
     * retirer sa référence de tous les projets.
     */
    const contactId = String(contact.id)

    for (const projet of projets || []) {
      const ids =
        String(projet?.contacts_lies || '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)

      if (!ids.includes(contactId)) {
        continue
      }

      const nextIds =
        ids.filter(
          (id) => id !== contactId
        )

      const { error: projectError } =
        await supabase
          .from('projets')
          .update({
            contacts_lies:
              nextIds.join(','),
          })
          .eq('id', projet.id)

      if (projectError) {
        console.error(
          'Erreur nettoyage contact/projet :',
          projectError
        )

        return
      }
    }

    const { error } =
      await supabase
        .from('contacts')
        .delete()
        .eq('id', contact.id)
    if (error) { console.error('Erreur suppression contact :', error); return }
    onDeleted?.(contact.id)
    onRetour()
  }

  const category = getCategory(contact.categorie)

  /*
   * Les projets associés sont lus depuis
   * projets.contacts_lies, source de vérité actuelle.
   */
  const linkedProjects = (projets || []).filter((projet) => {
    const ids = String(projet?.contacts_lies || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)

    return ids.includes(String(contact.id))
  })

  const dernierePriseContact =
    contact.derniere_prise_contact
      ? new Date(contact.derniere_prise_contact)
      : null

  const dernierePriseContactLabel =
    dernierePriseContact
      ? dernierePriseContact.toLocaleDateString(
          'fr-FR',
          {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }
        )
      : 'Pas encore renseigné'

  return (
    <main className="hb-feature-page hb-contact-detail-page hb-contact-relational">
      
      {/* ── Barre supérieure ───────────────────────────── */}
      <div className="hb-contact-detail-topbar hb-contact-relational-topbar">
        <button
          className="hb-contact-back"
          type="button"
          onClick={onRetour}
        >
          ← Mon réseau
        </button>

        <div className="hb-contact-save-status">
          {saving
            ? 'Sauvegarde...'
            : lastSaved
              ? `Sauvegardé à ${lastSaved}`
              : 'Modifications enregistrées automatiquement'}
        </div>

        <Button
          variant="secondary"
          onClick={() => saveContact()}
        >
          Enregistrer
        </Button>
      </div>


      {/* ── Identité ────────────────────────────────────── */}
      <section className="hb-rel-contact-identity">
        <div
          className="hb-contact-avatar hb-rel-contact-avatar"
          style={{
            color: category.color,
            background: category.bg,
          }}
        >
          {getInitials(contact)}
        </div>

        <div className="hb-rel-contact-person">
          <div className="hb-rel-contact-name">
            <input
              value={contact.prenom || ''}
              onChange={(e) =>
                updateField(
                  'prenom',
                  e.target.value
                )
              }
              placeholder="Prénom"
              aria-label="Prénom"
            />

            <input
              value={contact.nom || ''}
              onChange={(e) =>
                updateField(
                  'nom',
                  e.target.value
                )
              }
              placeholder="Nom"
              aria-label="Nom"
            />
          </div>

          <div className="hb-rel-contact-meta">
            <select
              className="hb-rel-category-select"
              value={contact.categorie || 'Autre'}
              onChange={(e) =>
                updateField(
                  'categorie',
                  e.target.value
                )
              }
              style={{
                color: category.color,
                background: category.bg,
              }}
              aria-label="Catégorie"
            >
              {CATEGORIES
                .filter(
                  (item) =>
                    item.id !== 'Tous'
                )
                .map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.label}
                  </option>
                ))}
            </select>

            <div className="hb-rel-inline-contact">
              <input
                type="email"
                value={contact.email || ''}
                onChange={(e) =>
                  updateField(
                    'email',
                    e.target.value
                  )
                }
                placeholder="Ajouter un email"
                aria-label="Email"
              />

              {contact.email && (
                <a
                  className="hb-rel-inline-action"
                  href={`mailto:${contact.email}`}
                  aria-label="Envoyer un email"
                  title="Envoyer un email"
                >
                  ↗
                </a>
              )}
            </div>

            <div className="hb-rel-inline-contact">
              <input
                type="tel"
                value={contact.telephone || ''}
                onChange={(e) =>
                  updateField(
                    'telephone',
                    e.target.value
                  )
                }
                placeholder="Ajouter un téléphone"
                aria-label="Téléphone"
              />

              {contact.telephone && (
                <a
                  className="hb-rel-inline-action"
                  href={`tel:${contact.telephone}`}
                  aria-label="Appeler"
                  title="Appeler"
                >
                  ↗
                </a>
              )}
            </div>
          </div>

          {linkedProjects.length > 0 && (
            <div className="hb-rel-project-links">
              <span className="hb-rel-project-caption">
                Projet{linkedProjects.length > 1 ? 's' : ''}
              </span>

              {linkedProjects.map((projet) => (
                <span
                  key={projet.id}
                  className="hb-rel-project-chip"
                >
                  {projet.nom}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>


      {/* ── Corps relationnel ───────────────────────────── */}
      <section className="hb-rel-contact-body">

        {/* Relation */}
        <Card className="hb-rel-relation-card">
          <div className="hb-rel-section-head">
            <div>
              <p className="hb-panel-label">
                Relation
              </p>

              <h2 className="hb-rel-section-title">
                Garder le lien simplement.
              </h2>
            </div>
          </div>

          <div className="hb-rel-last-contact">
            <span>
              Dernier échange
            </span>

            <strong>
              {dernierePriseContactLabel}
            </strong>
          </div>

          <div className="hb-rel-actions">
            <a
              className={`hb-rel-action ${
                !contact.email
                  ? 'is-disabled'
                  : ''
              }`}
              href={
                contact.email
                  ? `mailto:${contact.email}`
                  : undefined
              }
            >
              <span>Email</span>
              <small>
                Écrire un message
              </small>
            </a>

            <a
              className={`hb-rel-action ${
                !contact.telephone
                  ? 'is-disabled'
                  : ''
              }`}
              href={
                contact.telephone
                  ? `tel:${contact.telephone}`
                  : undefined
              }
            >
              <span>Appeler</span>
              <small>
                Lancer un appel
              </small>
            </a>
          </div>

          <button
            type="button"
            className="hb-rel-contacted-btn"
            onClick={markContacted}
          >
            Marquer comme contacté aujourd'hui
          </button>
        </Card>


        {/* Mémoire */}
        <Card className="hb-rel-memory-card">
          <div className="hb-rel-section-head">
            <div>
              <p className="hb-panel-label">
                Mémoire relationnelle
              </p>

              <h2 className="hb-rel-section-title">
                Ce que tu veux retenir.
              </h2>

              <p className="hb-rel-section-description">
                Contexte, discussions, sujets à reprendre ou informations importantes.
              </p>
            </div>
          </div>

          <textarea
            className="hb-rel-memory-textarea"
            value={contact.notes || ''}
            onChange={(e) =>
              updateField(
                'notes',
                e.target.value
              )
            }
            placeholder="Ex. : rencontrée lors de..., nous avons parlé de..., penser à lui reparler de..."
            rows={12}
          />
        </Card>
      </section>


      {/* ── Zone dangereuse ─────────────────────────────── */}
      <div className="hb-rel-danger-zone">
        <button
          type="button"
          className="hb-contact-delete-btn hb-rel-delete-btn"
          onClick={deleteContact}
        >
          Supprimer ce contact
        </button>
      </div>

    </main>
  )

}


function contactStorageKey(userId) {
  return `hbplus_reseau_contact_${userId}`
}

function sauvegarderContactOuvert(userId, contact) {
  if (!userId) return

  try {
    if (!contact?.id) {
      localStorage.removeItem(contactStorageKey(userId))
      return
    }

    localStorage.setItem(
      contactStorageKey(userId),
      JSON.stringify({
        id: contact.id,
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error('[HB+] Sauvegarde fiche contact :', error)
  }
}

function lireContactOuvert(userId) {
  if (!userId) return null

  try {
    const raw = localStorage.getItem(contactStorageKey(userId))
    if (!raw) return null

    const parsed = JSON.parse(raw)
    return parsed?.id ?? null
  } catch (error) {
    console.error('[HB+] Lecture fiche contact :', error)
    return null
  }
}


function nouveauContactDraftKey(userId) {
  return `hbplus_nouveau_contact_draft_${userId}`
}

function lireBrouillonNouveauContact(userId) {
  if (!userId) return null

  try {
    const raw = localStorage.getItem(
      nouveauContactDraftKey(userId)
    )

    return raw ? JSON.parse(raw) : null
  } catch (error) {
    console.error(
      '[HB+] Lecture brouillon nouveau contact :',
      error
    )
    return null
  }
}

function sauvegarderBrouillonNouveauContact(
  userId,
  contact
) {
  if (!userId) return

  try {
    const key = nouveauContactDraftKey(userId)

    const vide =
      !contact?.prenom?.trim() &&
      !contact?.nom?.trim() &&
      !contact?.email?.trim() &&
      !contact?.telephone?.trim() &&
      !contact?.notes?.trim() &&
      (
        !contact?.categorie ||
        contact.categorie === 'Professionnel'
      )

    if (vide) {
      localStorage.removeItem(key)
      return
    }

    localStorage.setItem(
      key,
      JSON.stringify({
        ...contact,
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error(
      '[HB+] Sauvegarde brouillon nouveau contact :',
      error
    )
  }
}

export default function ReseauPage({ user, onOuvrirFicheContact, onFermerFicheContact }) {
  const [contacts, setContacts] = useState([])
  const [projets, setProjets] = useState([])
  const [crmRelations, setCrmRelations] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('Tous')
  const [selectedCommercialStatus, setSelectedCommercialStatus] = useState('Tous')
  const [query, setQuery] = useState('')
  const [selectedContact, setSelectedContact] = useState(null)
  const [projectContactsOpen, setProjectContactsOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [creation, setCreation] = useState(false)
  const [nouveauContact, setNouveauContact] = useState(() => {
    const brouillon =
      lireBrouillonNouveauContact(user?.id)

    return brouillon
      ? {
          prenom: brouillon.prenom || '',
          nom: brouillon.nom || '',
          categorie:
            brouillon.categorie ||
            'Professionnel',
          email: brouillon.email || '',
          telephone: brouillon.telephone || '',
          notes: brouillon.notes || '',
        }
      : {
          prenom: '',
          nom: '',
          categorie: 'Professionnel',
          email: '',
          telephone: '',
          notes: '',
        }
  })

  useEffect(() => {
    sauvegarderBrouillonNouveauContact(
      user?.id,
      nouveauContact
    )
  }, [user?.id, nouveauContact])

  async function loadAll() {
    if (!user?.id) return
    setLoading(true)
    const [
      { data: contactData, error: contactError },
      { data: projectData, error: projectError },
      { data: crmRelationData, error: crmRelationError },
    ] = await Promise.all([
      supabase.from('contacts').select('*').eq('utilisateur_id', user.id).order('prenom', { ascending: true }),
      supabase.from('projets').select('id, nom, statut, archive').eq('utilisateur_id', user.id).eq('archive', false).neq('statut', 'Terminé').order('nom', { ascending: true }),
      supabase.from('crm_relations').select('id, contact_id, statut_relation, qualification').eq('utilisateur_id', user.id),
    ])
    if (contactError) console.error('Erreur contacts :', contactError)
    if (projectError) console.error('Erreur projets :', projectError)
    if (crmRelationError) console.error('Erreur relations CRM :', crmRelationError)

    const contactsCharges = contactData || []
    setContacts(contactsCharges)
    setCrmRelations(crmRelationData || [])

    const contactIdSauve = lireContactOuvert(user?.id)

    if (contactIdSauve) {
      const contactARestaurer = contactsCharges.find(
        (contact) => String(contact.id) === String(contactIdSauve)
      )

      if (contactARestaurer) {
        setSelectedContact(contactARestaurer)
      } else {
        sauvegarderContactOuvert(user?.id, null)
      }
    }
    setProjets(projectData || [])
    setLoading(false)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadAll()
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }

    // Recharge uniquement lorsque l'utilisateur change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  async function createContact() {
    if (!nouveauContact.prenom.trim()) return

    setCreation(true)

    try {
      const data = await creerContact(nouveauContact)

      setContacts((current) => [
        ...current,
        data,
      ])

      setNouveauContact({
        prenom: '',
        nom: '',
        categorie: 'Professionnel',
        email: '',
        telephone: '',
        notes: '',
      })

      sauvegarderBrouillonNouveauContact(
        user?.id,
        {
          prenom: '',
          nom: '',
          categorie: 'Professionnel',
          email: '',
          telephone: '',
          notes: '',
        }
      )

      setSheetOpen(false)
    } catch (error) {
      console.error(
        'Erreur création contact :',
        error
      )
    } finally {
      setCreation(false)
    }
  }

  const counts = useMemo(() => {
    const base = { Tous: contacts.length }
    CATEGORIES.filter((item) => item.id !== 'Tous').forEach((cat) => {
      base[cat.id] = contacts.filter((c) => c.categorie === cat.id).length
    })
    return base
  }, [contacts])

  const commercialRelationByContact = useMemo(
    () =>
      new Map(
        crmRelations.map((relation) => [
          String(relation.contact_id),
          relation,
        ])
      ),
    [crmRelations]
  )

  const commercialCounts = useMemo(() => {
    let prospects = 0
    let clients = 0
    let autres = 0

    contacts.forEach((contact) => {
      const relation =
        commercialRelationByContact.get(String(contact.id))

      if (relation?.statut_relation === 'client') {
        clients += 1
      } else {
        autres += 1

        if (relation) {
          prospects += 1
        }
      }
    })

    return {
      Tous: contacts.length,
      Prospects: prospects,
      Clients: clients,
      'Autres contacts': autres,
    }
  }, [contacts, commercialRelationByContact])

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase()

    return contacts.filter((contact) => {
      const matchCategory =
        selectedCategory === 'Tous' ||
        contact.categorie === selectedCategory

      const relation =
        commercialRelationByContact.get(String(contact.id))

      let matchCommercial = true

      if (selectedCommercialStatus === 'Clients') {
        matchCommercial =
          relation?.statut_relation === 'client'
      } else if (selectedCommercialStatus === 'Autres contacts') {
        matchCommercial =
          !relation || relation.statut_relation !== 'client'
      }

      const fullText =
        `${contact.prenom || ''} ${contact.nom || ''} ${contact.email || ''}`
          .toLowerCase()

      const matchQuery =
        !normalized || fullText.includes(normalized)

      return (
        matchCategory &&
        matchCommercial &&
        matchQuery
      )
    })
  }, [
    contacts,
    selectedCategory,
    selectedCommercialStatus,
    query,
    commercialRelationByContact,
  ])

  /*
   * ==========================================================
   * SOURCE DE VÉRITÉ CONTACT <-> PROJET
   * ==========================================================
   *
   * La relation est lue uniquement depuis :
   * projets.contacts_lies
   *
   * contacts.projet_lie est désormais considéré comme legacy.
   */

  const contactsByProject = useMemo(() => {
    return (projets || [])
      .map((projet) => {
        const ids =
          String(projet?.contacts_lies || '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)

        return {
          projet,

          contacts: contacts.filter((contact) =>
            ids.includes(String(contact.id))
          ),
        }
      })
      .filter(
        (group) =>
          group.contacts.length > 0
      )
  }, [contacts, projets])

  const contactsWithProject = useMemo(() => {
    const ids = new Set()

    ;(projets || []).forEach((projet) => {
      String(projet?.contacts_lies || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .forEach((id) => ids.add(id))
    })

    return contacts.filter((contact) =>
      ids.has(String(contact.id))
    ).length
  }, [contacts, projets])


  if (selectedContact) {
    return (
      <FicheContact
        contactInitial={selectedContact}
        projets={projets}
        onRetour={() => {
          setSelectedContact(null)
          sauvegarderContactOuvert(user?.id, null)
        }}
        onUpdated={(contactMisAJour) => {
          setContacts((current) =>
            current.map((contact) =>
              contact.id === contactMisAJour.id
                ? contactMisAJour
                : contact
            )
          )

          setSelectedContact(contactMisAJour)
        }}
        onDeleted={(contactId) => {
          setContacts((current) =>
            current.filter((contact) =>
              contact.id !== contactId
            )
          )

          setSelectedContact(null)
          sauvegarderContactOuvert(user?.id, null)
        }}
        onOuvrirFicheContact={onOuvrirFicheContact}
        onFermerFicheContact={onFermerFicheContact}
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
          <strong className="hb-contact-stat-value hb-type-t9">{contacts.length}</strong>
          <p>Total dans ton réseau.</p>
        </Card>
        <Card>
          <p className="hb-panel-label">Liés aux projets</p>

          <button
            type="button"
            className="hb-contact-stat-value hb-type-t9 hb-contact-stat-project-link"
            onClick={() => setProjectContactsOpen(true)}
            aria-label="Voir les contacts liés aux projets"
          >
            {contactsWithProject}
          </button>

          <p>Relations rattachées à un projet actif.</p>
        </Card>
      </section>

      <section className="hb-network-toolbar">
        <div className="hb-network-filter-stack">
          <div className="hb-network-filters">
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                className={selectedCategory === category.id ? 'is-active' : ''}
                onClick={() => setSelectedCategory(category.id)}
                style={{
                  '--category-color': category.color,
                  '--category-bg': category.bg,
                }}
              >
                <span>{category.label}</span>
                <strong>{counts[category.id] || 0}</strong>
              </button>
            ))}
          </div>

          <div className="hb-network-commercial-select">
            <select
              value={selectedCommercialStatus}
              onChange={(e) =>
                setSelectedCommercialStatus(e.target.value)
              }
              aria-label="Filtrer les contacts"
            >
              <option value="Tous">
                Tous les contacts
              </option>

              <option value="Clients">
                Clients ({commercialCounts.Clients || 0})
              </option>

              <option value="Autres contacts">
                Autres contacts ({commercialCounts['Autres contacts'] || 0})
              </option>
            </select>
          </div>
        </div>

        <div className="hb-network-search">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher..."
          />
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
                <button key={contact.id} className="hb-contact-card" type="button" onClick={() => {
                              setSelectedContact(contact)
                              sauvegarderContactOuvert(user?.id, contact)
                            }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span className="hb-contact-avatar" style={{ color: category.color, background: category.bg }}>
                      {getInitials(contact)}
                    </span>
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

      {projectContactsOpen && (
        <div
          className="hb-project-contacts-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setProjectContactsOpen(false)
            }
          }}
        >
          <section
            className="hb-project-contacts-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hb-project-contacts-title"
          >
            <button
              type="button"
              className="hb-project-contacts-close"
              onClick={() => setProjectContactsOpen(false)}
              aria-label="Fermer"
            >
              ×
            </button>

            <div className="hb-project-contacts-head">
              <p className="hb-kicker">Réseau</p>

              <h2
                id="hb-project-contacts-title"
                className="hb-type-t3"
              >
                Contacts liés aux projets
              </h2>

              <p>
                {contactsWithProject} relation{contactsWithProject > 1 ? 's' : ''} rattachée{contactsWithProject > 1 ? 's' : ''} à tes projets.
              </p>
            </div>

            <div className="hb-project-contacts-groups">
              {contactsByProject.length === 0 ? (
                <div className="hb-project-contacts-empty">
                  Aucun contact n'est encore rattaché à un projet.
                </div>
              ) : (
                contactsByProject.map(({ projet, contacts: linkedContacts }) => (
                  <div
                    key={projet.id}
                    className="hb-project-contacts-group"
                  >
                    <div className="hb-project-contacts-project">
                      <div>
                        <span className="hb-panel-label">
                          Projet
                        </span>

                        <h3 className="hb-type-t4">
                          {projet.nom}
                        </h3>
                      </div>

                      <span className="hb-project-contacts-count">
                        {linkedContacts.length}
                      </span>
                    </div>

                    <div className="hb-project-contacts-list">
                      {linkedContacts.map((contact) => {
                        const category = getCategory(contact.categorie)

                        return (
                          <button
                            key={contact.id}
                            type="button"
                            className="hb-project-contact-row"
                            onClick={() => {
                              setProjectContactsOpen(false)
                              setSelectedContact(contact)
                              sauvegarderContactOuvert(user?.id, contact)
                            }}
                          >
                            <span
                              className="hb-contact-avatar"
                              style={{
                                color: category.color,
                                background: category.bg,
                              }}
                            >
                              {getInitials(contact)}
                            </span>

                            <span className="hb-project-contact-copy">
                              <strong>
                                {contact.prenom} {contact.nom}
                              </strong>

                              <small>
                                {contact.categorie || 'Autre'}
                              </small>
                            </span>

                            <span
                              className="hb-project-contact-arrow"
                              aria-hidden="true"
                            >
                              →
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      <ContactFormSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onCreate={createContact}
        nouveauContact={nouveauContact}
        setNouveauContact={setNouveauContact}
        creation={creation}
      />


</main>
  )
}