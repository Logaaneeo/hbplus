import { useState } from 'react'
import { supabase } from '../../services/supabase/client.js'
import LegalModal, {
  HB_LEGAL_VERSION,
} from '../../components/legal/LegalModal.jsx'

export default function PremiumPage({
  abonnement,
  onCheckout,
  onNavigate,
  user,
}) {
  const [checkoutEnCours, setCheckoutEnCours] = useState(false)
  const [conditionsAcceptees, setConditionsAcceptees] = useState(false)
  const [legalOpen, setLegalOpen] = useState(null)
  const [erreur, setErreur] = useState('')

  const dejaPremium =
    abonnement?.plan === 'pro' &&
    ['active', 'trialing'].includes(
      String(abonnement?.statut || '').toLowerCase()
    )

  async function enregistrerAcceptation() {
    if (!user?.id) {
      throw new Error('Utilisateur non connecté.')
    }

    const { error } =
      await supabase
        .from('legal_acceptances')
        .upsert(
          {
            utilisateur_id: user.id,
            document_type: 'cgv',
            version: HB_LEGAL_VERSION,
            contexte: 'premium_checkout',
            accepted_at: new Date().toISOString(),
          },
          {
            onConflict: 'utilisateur_id,document_type,version',
          }
        )

    if (error) throw error
  }

  async function lancerCheckout() {
    if (checkoutEnCours || dejaPremium) return

    if (!conditionsAcceptees) {
      setErreur(
        'Lis et accepte les CGV et les CGU pour continuer avec HB+.'
      )
      return
    }

    setErreur('')
    setCheckoutEnCours(true)

    try {
      await enregistrerAcceptation()
      await onCheckout?.()
    } catch (error) {
      console.error('[HB+] Acceptation / Checkout :', error)
      setErreur(
        "Impossible d'enregistrer ton acceptation pour le moment."
      )
    } finally {
      setCheckoutEnCours(false)
    }
  }

  return (
    <>
      <div
        className="hb-trial-welcome-overlay"
        role="presentation"
        style={{
          position: 'absolute',
          minHeight: '100%',
        }}
      >
        <section
          className="hb-trial-welcome"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hb-premium-title"
        >
          <div className="hb-trial-welcome-mark">
            HB+
          </div>

          <span className="hb-trial-welcome-kicker">
            HB+ PRO
          </span>

          <h2 id="hb-premium-title">
            Ton essai est terminé.
          </h2>

          <p>
            Tes données sont toujours là. Continue avec HB+
            pour retrouver ton CRM, tes relances et Brain
            exactement là où tu les as laissés.
          </p>

          <div className="hb-trial-welcome-highlight">
            <strong>14,99 € TTC / mois</strong>
            <span>
              Sans engagement · Résiliable à tout moment
            </span>
          </div>

          {dejaPremium ? (
            <>
              <div
                style={{
                  marginBottom: 14,
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'rgba(103,185,143,.10)',
                  color: '#397b5a',
                  fontFamily: 'var(--hb-font-ui)',
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                Ton abonnement HB+ PRO est actif.
              </div>

              <button
                type="button"
                className="hb-trial-welcome-button"
                onClick={() => onNavigate?.('dashboard')}
              >
                Retourner dans HB+
              </button>
            </>
          ) : (
            <>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  margin: '0 0 15px',
                  padding: '0 4px',
                  color: 'var(--hb-text, #6b6375)',
                  fontFamily: 'var(--hb-font-body)',
                  fontSize: 11,
                  lineHeight: 1.55,
                  textAlign: 'left',
                }}
              >
                <input
                  type="checkbox"
                  checked={conditionsAcceptees}
                  onChange={(event) => {
                    setConditionsAcceptees(event.target.checked)
                    setErreur('')
                  }}
                  style={{
                    flex: '0 0 auto',
                    marginTop: 2,
                    accentColor: 'var(--hb-accent, #aa3bff)',
                  }}
                />

                <span>
                  J’ai lu et j’accepte les{' '}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault()
                      setLegalOpen('cgv')
                    }}
                    style={{
                      border: 0,
                      padding: 0,
                      background: 'transparent',
                      color: 'var(--hb-accent, #aa3bff)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      font: 'inherit',
                      fontWeight: 800,
                    }}
                  >
                    CGV
                  </button>{' '}
                  et les{' '}
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault()
                      setLegalOpen('cgu')
                    }}
                    style={{
                      border: 0,
                      padding: 0,
                      background: 'transparent',
                      color: 'var(--hb-accent, #aa3bff)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      font: 'inherit',
                      fontWeight: 800,
                    }}
                  >
                    CGU
                  </button>
                  .
                </span>
              </label>

              {erreur && (
                <p
                  role="alert"
                  style={{
                    maxWidth: 'none',
                    margin: '0 0 12px',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(179,38,95,.07)',
                    color: '#b3265f',
                    fontSize: 11,
                    fontWeight: 750,
                    textAlign: 'left',
                  }}
                >
                  {erreur}
                </p>
              )}

              <button
                type="button"
                className="hb-trial-welcome-button"
                disabled={checkoutEnCours}
                onClick={lancerCheckout}
                style={{
                  opacity: checkoutEnCours ? 0.7 : 1,
                  cursor: checkoutEnCours ? 'wait' : 'pointer',
                }}
              >
                {checkoutEnCours
                  ? 'Ouverture du paiement...'
                  : 'Continuer avec HB+'}
              </button>
            </>
          )}

          <small>
            Paiement sécurisé via Stripe.
          </small>
        </section>
      </div>

      {legalOpen && (
        <LegalModal
          type={legalOpen}
          onClose={() => setLegalOpen(null)}
        />
      )}
    </>
  )
}
