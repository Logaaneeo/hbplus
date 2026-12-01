import { Button } from '../../components/ui/index.js'

const CATEGORIES = [
  { id: 'Professionnel', label: 'Professionnel' },
  { id: 'Mentor', label: 'Mentor' },
  { id: 'Famille', label: 'Famille' },
  { id: 'Amis', label: 'Amis' },
  { id: 'Autre', label: 'Autre' },
]

export default function ContactFormSheet({
  open,
  onClose,
  onCreate,
  nouveauContact,
  setNouveauContact,
  creation,
}) {
  if (!open) return null

  return (
    <div className="hb-network-overlay">
      <div className="hb-contact-sheet">
        <div className="hb-contact-sheet-head">
          <div>
            <p className="hb-kicker">Création</p>
            <h2 className="hb-type-t3">
              Nouveau contact
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="hb-contact-form">
          <div className="hb-contact-form-grid">
            <label>
              Prénom
              <input
                value={nouveauContact.prenom}
                onChange={e =>
                  setNouveauContact(c => ({
                    ...c,
                    prenom: e.target.value,
                  }))
                }
                placeholder="Prénom"
                autoFocus
              />
            </label>

            <label>
              Nom
              <input
                value={nouveauContact.nom}
                onChange={e =>
                  setNouveauContact(c => ({
                    ...c,
                    nom: e.target.value,
                  }))
                }
                placeholder="Nom"
              />
            </label>
          </div>

          <label>
            Catégorie
            <select
              value={nouveauContact.categorie}
              onChange={e =>
                setNouveauContact(c => ({
                  ...c,
                  categorie: e.target.value,
                }))
              }
            >
              {CATEGORIES.map(cat => (
                <option
                  key={cat.id}
                  value={cat.id}
                >
                  {cat.label}
                </option>
              ))}
            </select>
          </label>

          <div className="hb-contact-form-grid">
            <label>
              Email
              <input
                type="email"
                value={nouveauContact.email}
                onChange={e =>
                  setNouveauContact(c => ({
                    ...c,
                    email: e.target.value,
                  }))
                }
                placeholder="email@exemple.fr"
              />
            </label>

            <label>
              Téléphone
              <input
                value={nouveauContact.telephone}
                onChange={e =>
                  setNouveauContact(c => ({
                    ...c,
                    telephone: e.target.value,
                  }))
                }
                placeholder="06..."
              />
            </label>
          </div>

          <label>
            Notes
            <textarea
              value={nouveauContact.notes}
              onChange={e =>
                setNouveauContact(c => ({
                  ...c,
                  notes: e.target.value,
                }))
              }
              placeholder="Contexte, relation, prochaine relance..."
              rows={4}
            />
          </label>
        </div>

        <div className="hb-contact-sheet-actions">
          <Button
            variant="ghost"
            onClick={onClose}
          >
            Annuler
          </Button>

          <Button
            variant="primary"
            onClick={onCreate}
            disabled={
              !nouveauContact.prenom.trim() ||
              creation
            }
          >
            {creation
              ? 'Création...'
              : 'Créer le contact'}
          </Button>
        </div>
      </div>
    </div>
  )
}
