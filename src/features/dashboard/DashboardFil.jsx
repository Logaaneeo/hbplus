import { timestampDeadlineLocale } from '../../utils/dateLocal.js'
import { useMemo } from 'react'
import '../../styles/components/dashboard-fil.css'
import { dateLocaleKey } from '../../utils/dateLocal.js'


function estTermine(item) {
  const statut = String(item?.statut || '').toLowerCase()

  return Boolean(
    item?.traite ||
    item?.completee ||
    statut === 'terminé' ||
    statut === 'terminée'
  )
}


function label(item) {
  return (
    item?.texte ||
    item?.titre ||
    item?.title ||
    item?.nom ||
    'Élément'
  )
}


function aujourdHuiKey() {
  return dateLocaleKey()
}


export default function DashboardFil({
  top3 = [],
  enAttente = [],
  projets = [],
  evenements = [],
  prochaineBascule = null,
  onNavigate,
}) {

  const informations = useMemo(() => {
    const items = []

    /*
     * TOP 3
     */
    const completees =
      top3.filter(estTermine).length

    if (top3.length > 0) {
      items.push({
        type: 'top3',
        categorie: 'TOP 3',
        texte:
          completees === top3.length
            ? 'Tes priorités du jour sont terminées.'
            : `${completees}/${top3.length} priorité${
                top3.length > 1 ? 's' : ''
              } terminée${
                completees > 1 ? 's' : ''
              } aujourd’hui.`,
        onClick: () => {
          document
            .querySelector('.hb-dash-top3-card')
            ?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            })
        },
      })
    }


    /*
     * ATTENTES
     */
    if (enAttente.length > 0) {
      items.push({
        type: 'attente',
        categorie: 'EN ATTENTE',
        texte: `${enAttente.length} élément${
          enAttente.length > 1 ? 's' : ''
        } attend${
          enAttente.length > 1 ? 'ent' : ''
        } encore une réponse ou une décision.`,
        onClick: () => {
          document
            .querySelector('.hb-wait-decision')
            ?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            })
        },
      })
    }


    /*
     * PROJET ACTIF
     */
    const projetActif =
      projets.find(
        (projet) =>
          !projet?.archive &&
          !estTermine(projet)
      )

    if (projetActif) {
      items.push({
        type: 'projet',
        categorie: 'PROJET',
        texte: `« ${label(
          projetActif
        )} » est toujours en cours.`,
        onClick: () =>
          onNavigate?.('projets'),
      })
    }


    /*
     * ECHEANCE PROJET
     */
    const projetsAvecDeadline =
      projets
        .filter(
          (projet) =>
            !projet?.archive &&
            projet?.deadline
        )
        .map((projet) => ({
          ...projet,
          _deadline: timestampDeadlineLocale(projet.deadline),
        }))
        .filter(
          (projet) =>
            Number.isFinite(projet._deadline)
        )
        .sort(
          (a, b) =>
            a._deadline - b._deadline
        )

    const prochaineEcheance =
      projetsAvecDeadline[0]

    if (prochaineEcheance) {
      const maintenant = new Date()
      maintenant.setHours(0, 0, 0, 0)

      const deadline =
        new Date(
          prochaineEcheance._deadline
        )

      deadline.setHours(0, 0, 0, 0)

      const jours =
        Math.ceil(
          (deadline - maintenant) /
            (1000 * 60 * 60 * 24)
        )

      const labelJours =
        jours < 0
          ? 'en retard'
          : jours === 0
            ? 'aujourd’hui'
            : jours === 1
              ? 'demain'
              : `dans ${jours} jours`

      items.push({
        type: 'echeance',
        categorie: 'ÉCHÉANCE',
        texte: `« ${label(
          prochaineEcheance
        )} » arrive ${labelJours}.`,
        onClick: () =>
          onNavigate?.('projets'),
      })
    }


    /*
     * AGENDA
     */
    const today =
      aujourdHuiKey()

    const eventsToday =
      evenements
        .filter(
          (event) =>
            event?.date === today
        )
        .sort((a, b) =>
          String(a?.heure || '')
            .localeCompare(
              String(b?.heure || '')
            )
        )

    if (eventsToday.length > 0) {
      const prochain =
        eventsToday[0]

      items.push({
        type: 'agenda',
        categorie: 'AGENDA',
        texte: `Aujourd’hui : ${
          prochain.heure
            ? `${prochain.heure} · `
            : ''
        }${label(prochain)}.`,
        onClick: () =>
          onNavigate?.('planning'),
      })
    }


    /*
     * PROCHAINE BASCULE
     */
    if (
      prochaineBascule &&
      Number.isFinite(
        Number(prochaineBascule.mins)
      ) &&
      Number(prochaineBascule.mins) >= 0
    ) {
      const destination =
        prochaineBascule.to === 'perso'
          ? 'temps personnel'
          : 'temps entreprise'

      items.push({
        type: 'rythme',
        categorie: 'RYTHME',
        texte: `Passage en ${destination} dans ${Math.max(
          1,
          Math.round(
            Number(
              prochaineBascule.mins
            )
          )
        )} min.`,
      })
    }


    /*
     * MESSAGE HB+
     */
    items.push({
      type: 'hb',
      categorie: 'HB+',
      texte:
        'Tu n’as pas besoin de tout garder en tête. HB+ tient le fil.',
    })


    return items
  }, [
    top3,
    enAttente,
    projets,
    evenements,
    prochaineBascule,
    onNavigate,
  ])


  const renderItems = (prefix) =>
    informations.map(
      (info, index) => (

        <button
          key={`${prefix}-${index}`}
          type="button"
          className={`hb-fil-item is-${info.type}`}
          onClick={
            info.onClick ||
            undefined
          }
          disabled={!info.onClick}
        >

          <span className="hb-fil-item-dot" />

          <strong>
            {info.categorie}
          </strong>

          <span>
            {info.texte}
          </span>

        </button>
      )
    )


  return (
    <section className="hb-fil">

      <div className="hb-fil-brand">

        <span className="hb-fil-live-dot" />

        <div>
          <strong>LE FIL</strong>
          <small>EN DIRECT</small>
        </div>

      </div>


      <div className="hb-fil-window">

        <div className="hb-fil-track">

          <div className="hb-fil-group">
            {renderItems('first')}
          </div>

          <div
            className="hb-fil-group"
            aria-hidden="true"
          >
            {renderItems('second')}
          </div>

        </div>

      </div>

    </section>
  )
}
