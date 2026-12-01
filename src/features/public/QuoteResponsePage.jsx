import {
  useEffect,
  useState,
} from 'react'

import '../../styles/pages/quote-response.css'


const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://cqgicpvtrofzuizckfwi.supabase.co'


function money(value) {
  return new Intl.NumberFormat(
    'fr-FR',
    {
      style: 'currency',
      currency: 'EUR',
    }
  ).format(
    Number(value || 0)
  )
}


export default function QuoteResponsePage() {
  const [
    loading,
    setLoading,
  ] = useState(true)

  const [
    sending,
    setSending,
  ] = useState(false)

  const [
    quote,
    setQuote,
  ] = useState(null)

  const [
    result,
    setResult,
  ] = useState(null)

  const [
    error,
    setError,
  ] = useState('')

  const token =
    new URLSearchParams(
      window.location.search
    ).get('token') || ''


  useEffect(() => {
    let active = true

    async function loadQuote() {
      if (!token) {
        setError(
          'Ce lien de réponse au devis est invalide.'
        )

        setLoading(false)
        return
      }

      try {
        const response =
          await fetch(
            `${SUPABASE_URL}/functions/v1/quote-acceptance?token=${encodeURIComponent(
              token
            )}`,
            {
              method: 'GET',
              headers: {
                Accept:
                  'application/json',
              },
            }
          )

        const payload =
          await response
            .json()
            .catch(() => null)

        if (!response.ok) {
          throw new Error(
            payload?.error ||
            'Le devis n’a pas pu être chargé.'
          )
        }

        if (!active) return

        const loadedQuote =
          payload?.quote ||
          null

        setQuote(
          loadedQuote
        )

        /*
         * Si le lien a déjà été utilisé,
         * on affiche directement le retour
         * correspondant.
         */
        if (
          loadedQuote?.status ===
            'accepted' ||
          loadedQuote?.response ===
            'accepted'
        ) {
          setResult(
            'accepted'
          )
        }

        if (
          loadedQuote?.status ===
            'refused' ||
          loadedQuote?.response ===
            'refused'
        ) {
          setResult(
            'refused'
          )
        }
      } catch (err) {
        if (!active) return

        console.error(
          '[HB+] Chargement réponse devis',
          err
        )

        setError(
          err?.message ||
          'Le devis n’a pas pu être chargé.'
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadQuote()

    return () => {
      active = false
    }
  }, [token])


  async function respond(action) {
    if (
      sending ||
      !token
    ) {
      return
    }

    setSending(true)
    setError('')

    try {
      const response =
        await fetch(
          `${SUPABASE_URL}/functions/v1/quote-acceptance`,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                'application/json',

              Accept:
                'application/json',
            },

            body:
              JSON.stringify({
                token,
                action,
              }),
          }
        )

      const payload =
        await response
          .json()
          .catch(() => null)

      if (!response.ok) {
        throw new Error(
          payload?.error ||
          'Votre réponse n’a pas pu être enregistrée.'
        )
      }

      setResult(
        payload?.result ||
        (
          action === 'accept'
            ? 'accepted'
            : 'refused'
        )
      )
    } catch (err) {
      console.error(
        '[HB+] Réponse devis impossible',
        err
      )

      setError(
        err?.message ||
        'Votre réponse n’a pas pu être enregistrée.'
      )
    } finally {
      setSending(false)
    }
  }


  if (loading) {
    return (
      <main className="hb-quote-response-page">
        <section className="hb-quote-response-card is-loading">
          <div className="hb-quote-response-brand">
            HB<span>+</span>
          </div>

          <div className="hb-brain-loader" />

          <p>
            Chargement de votre devis…
          </p>
        </section>
      </main>
    )
  }


  if (error && !quote) {
    return (
      <main className="hb-quote-response-page">
        <section className="hb-quote-response-card">
          <div className="hb-quote-response-brand">
            HB<span>+</span>
          </div>

          <div className="hb-quote-response-icon is-error">
            !
          </div>

          <span className="hb-quote-response-eyebrow">
            Lien indisponible
          </span>

          <h1>
            Nous ne pouvons pas ouvrir ce devis.
          </h1>

          <p className="hb-quote-response-muted">
            {error}
          </p>
        </section>
      </main>
    )
  }


  if (result === 'accepted') {
    return (
      <main className="hb-quote-response-page">
        <section className="hb-quote-response-card">
          <div className="hb-quote-response-brand">
            HB<span>+</span>
          </div>

          <div className="hb-quote-response-icon">
            ✓
          </div>

          <span className="hb-quote-response-eyebrow">
            Merci pour votre retour
          </span>

          <h1>
            Nous avons bien réceptionné
            la validation de votre devis.
          </h1>

          {quote?.number && (
            <p className="hb-quote-response-muted">
              Le devis{' '}
              <strong>
                {quote.number}
              </strong>{' '}
              a été transmis comme accepté
              à{' '}
              {quote?.sellerName ||
                'l’entreprise'}.
            </p>
          )}

          <div className="hb-quote-response-finished">
            Votre réponse a bien été enregistrée.
          </div>
        </section>
      </main>
    )
  }


  if (result === 'refused') {
    return (
      <main className="hb-quote-response-page">
        <section className="hb-quote-response-card">
          <div className="hb-quote-response-brand">
            HB<span>+</span>
          </div>

          <div className="hb-quote-response-icon is-refused">
            ×
          </div>

          <span className="hb-quote-response-eyebrow">
            Merci pour votre retour
          </span>

          <h1>
            Nous avons bien réceptionné
            le refus de votre devis.
          </h1>

          {quote?.number && (
            <p className="hb-quote-response-muted">
              Le refus du devis{' '}
              <strong>
                {quote.number}
              </strong>{' '}
              a bien été transmis à{' '}
              {quote?.sellerName ||
                'l’entreprise'}.
            </p>
          )}

          <div className="hb-quote-response-finished">
            Votre réponse a bien été enregistrée.
          </div>
        </section>
      </main>
    )
  }


  return (
    <main className="hb-quote-response-page">
      <section className="hb-quote-response-card">
        <div className="hb-quote-response-brand">
          HB<span>+</span>
        </div>

        <span className="hb-quote-response-eyebrow">
          {quote?.sellerName ||
            'Votre devis'}
        </span>

        <h1>
          Votre devis{' '}
          {quote?.number || ''}
        </h1>

        {quote?.clientName && (
          <p className="hb-quote-response-client">
            Destinataire :{' '}
            {quote.clientName}
          </p>
        )}

        <div className="hb-quote-response-amount">
          {money(
            quote?.amountTtc
          )}
        </div>

        <div className="hb-quote-response-divider" />

        <p className="hb-quote-response-muted">
          Vous pouvez accepter ou refuser
          ce devis directement depuis cette
          page. Votre réponse sera immédiatement
          transmise à l’entreprise.
        </p>

        {error && (
          <div className="hb-quote-response-alert">
            {error}
          </div>
        )}

        <div className="hb-quote-response-actions">
          <button
            type="button"
            className="hb-quote-response-accept"
            disabled={sending}
            onClick={() =>
              respond('accept')
            }
          >
            {sending
              ? 'Enregistrement…'
              : 'Accepter le devis'}
          </button>

          <button
            type="button"
            className="hb-quote-response-refuse"
            disabled={sending}
            onClick={() =>
              respond('refuse')
            }
          >
            Refuser le devis
          </button>
        </div>

        <p className="hb-quote-response-small">
          Une fois votre réponse enregistrée,
          le devis est figé dans HB+.
        </p>
      </section>
    </main>
  )
}
