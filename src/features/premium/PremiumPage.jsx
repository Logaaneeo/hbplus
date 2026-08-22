import { useEffect, useState } from "react";
import "../../styles/pages/premium.css";
import { lancementOuvert } from "../../lib/access.js";
import { estInscrit, rejoindreListeAttente } from "../../services/waitlist.js";

export default function PremiumPage({ user, onNavigate, onCheckout }) {
  const ouvert = lancementOuvert();

  const [inscrit, setInscrit] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (ouvert) return;
    let actif = true;
    estInscrit(user).then((v) => { if (actif) setInscrit(v); });
    return () => { actif = false; };
  }, [user, ouvert]);

  async function rejoindre() {
    setEnvoi(true);
    try {
      await rejoindreListeAttente(user);
      setInscrit(true);
    } catch (e) {
      console.error(e);
      alert("Impossible de t'inscrire pour le moment. Réessaie dans un instant.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <main className="discover-hb">
      <section className="discover-hb__container">
        <span className="discover-hb__badge">HB+ Premium</span>

        <div className="discover-hb__hero">
          <h1 className="discover-hb__title hb-type-t1">
            Transformez vos meilleures idées en projets concrets.
          </h1>

          <p className="discover-hb__text">
            Vous avez retrouvé de la clarté avec la décharge mentale. HB+ vous aide maintenant à structurer, suivre et faire avancer vos idées.
          </p>

          <div className="discover-hb__grid">
            <div className="discover-hb__card">
              <div className="discover-hb__card-title">Top 3 guidé</div>
              <div className="discover-hb__card-text">Identifiez ce qui mérite vraiment votre attention.</div>
            </div>

            <div className="discover-hb__card">
              <div className="discover-hb__card-title">Projets</div>
              <div className="discover-hb__card-text">Transformez une idée claire en projet structuré.</div>
            </div>

            <div className="discover-hb__card">
              <div className="discover-hb__card-title">Planning</div>
              <div className="discover-hb__card-text">Posez vos priorités dans le temps, sans surcharge.</div>
            </div>

            <div className="discover-hb__card">
              <div className="discover-hb__card-title">Réseau</div>
              <div className="discover-hb__card-text">Identifiez les personnes qui peuvent vous aider.</div>
            </div>
          </div>

          {ouvert ? (
            // ── À partir du 7 septembre : le vrai paywall Stripe ──
            <>
              <div className="discover-hb__price">
                <span className="discover-hb__amount">12€</span>
                <span className="discover-hb__period">/ mois</span>
              </div>

              <div className="discover-hb__actions">
                <button className="discover-hb__primary" onClick={() => onCheckout?.()} type="button">
                  Débloquer HB+
                </button>
                <button className="discover-hb__secondary" onClick={() => onNavigate?.('decharge')} type="button">
                  Retour à la décharge
                </button>
              </div>
            </>
          ) : (
            // ── Avant le 7 septembre : liste d'attente ──
            <>
              <div className="discover-hb__price">
                <span className="discover-hb__period">Ouverture le 7 septembre</span>
              </div>

              <div className="discover-hb__actions">
                {inscrit ? (
                  <div
                    className="discover-hb__confirm"
                    style={{ fontWeight: 600, color: 'var(--hb-accent, #aa3bff)' }}
                  >
                    ✓ Tu es sur la liste · on te prévient le 7 septembre.
                  </div>
                ) : (
                  <button
                    className="discover-hb__primary"
                    onClick={rejoindre}
                    type="button"
                    disabled={envoi}
                  >
                    {envoi ? 'Un instant…' : 'Être prévenu·e le 7 septembre'}
                  </button>
                )}

                <button className="discover-hb__secondary" onClick={() => onNavigate?.('decharge')} type="button">
                  Retour à la décharge
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}