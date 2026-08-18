import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Inbox,
  Radar,
  Sparkles,
  Target,
  TriangleAlert,
} from 'lucide-react'
import {
  getContextesDeVie,
  getEvenements,
  getEtatQuotidien,
  getDerniereCloture,
  getProfil,
  getProjets,
  getElementsProjet,
  getTop3,
  setTop3,
  mettreAJourIdee,
} from '../../db.js'
import { maintenant } from '../../utils/contexteEngine.js'
import { etatDuJour } from '../../utils/etatDuJour.js'
import { construireContexteBrain } from '../../services/brain/brainContextService.js'
import {
  genererBriefingBrain,
  genererPropositionJourneeAllegee,
} from '../../services/brain/briefingService.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import './briefing.css'

const ACC = { perso: '226,109,143', pro: '139,123,240', neutre: '139,123,240' }

function dateISO(date) {
  return date.toISOString().slice(0, 10)
}

function addDays(base, days) {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d
}

function formatDate(value, options = {}) {
  if (!value) return ''
  const d = new Date(`${value}T12:00:00`)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...options })
}

function normaliseLabel(item) {
  return item?.texte || item?.titre || item?.nom || item?.title || 'Élément à suivre'
}

function estDansFenetre(value, start, end) {
  if (!value) return false
  const d = new Date(`${value}T12:00:00`)
  return d >= start && d <= end
}

function buildRadar(evenements, projets, start, end) {
  const evts = (evenements || [])
    .filter((e) => estDansFenetre(e.date, start, end))
    .map((e) => ({
      id: `evt-${e.id}`,
      type: 'Rendez-vous',
      date: e.date,
      heure: e.heure || null,
      titre: e.titre || e.nom || e.title || 'Rendez-vous',
    }))

  const deadlines = (projets || [])
    .filter((p) => !p.archive && p.statut !== 'Terminé' && estDansFenetre(p.deadline, start, end))
    .map((p) => ({
      id: `projet-${p.id}`,
      type: 'Échéance projet',
      date: p.deadline,
      heure: null,
      titre: p.nom || p.titre || 'Projet',
    }))

  return [...evts, ...deadlines].sort((a, b) => {
    const da = new Date(`${a.date}T${a.heure || '23:59'}:00`)
    const db = new Date(`${b.date}T${b.heure || '23:59'}:00`)
    return da - db
  })
}

function getTaskUpdatedDate(task) {
  return task?.updated_at || task?.date_modification || task?.completed_at || task?.date_completion || null
}

export default function BriefingPage({
 user, onDecharge, onEntrer }) {

  const [showAllegement, setShowAllegement] = useState(false)
  const [propositionAllegee, setPropositionAllegee] = useState(null)
  const [allegementChargement, setAllegementChargement] = useState(false)
  const [allegementErreur, setAllegementErreur] = useState('')

  const [chargement, setChargement] = useState(true)
  const [briefingBrain, setBriefingBrain] = useState(null)
  const [brainChargement, setBrainChargement] = useState(false)
  const [versionTempsReel, setVersionTempsReel] = useState(0)
  const [data, setData] = useState({
    contextes: [],
    evenements: [],
    top3: [],
    projets: [],
    taches: [],
    profil: null,
    etatQuotidien: null,
    derniereCloture: null,
  })

  async function validerJourneeAllegee() {
    if (
      !user?.id ||
      !propositionAllegee ||
      allegementChargement
    ) {
      return
    }

    setAllegementChargement(true)
    setAllegementErreur('')

    try {
      // Source de vérité : TOP 3 réellement présent en base.
      const top3Actuel = await getTop3(user.id)

      const idsActuels = new Set(
        (top3Actuel || [])
          .map((item) => String(item.id))
          .filter(Boolean)
      )

      /*
       * Brain propose les éléments à protéger.
       * On accepte uniquement les IDs qui existent réellement
       * dans le TOP 3 actuel.
       */
      const idsProteges = (
        propositionAllegee.a_proteger || []
      )
        .map((item) => item?.id)
        .filter(
          (id) =>
            id != null &&
            idsActuels.has(String(id))
        )

      /*
       * Les éléments "à réduire" restent eux aussi dans le TOP 3.
       * Brain n'a pas le droit de modifier leur contenu automatiquement.
       */
      const idsReduits = (
        propositionAllegee.a_reduire || []
      )
        .map((item) => item?.id)
        .filter(
          (id) =>
            id != null &&
            idsActuels.has(String(id))
        )

      const idsConserves = [
        ...new Set([
          ...idsProteges,
          ...idsReduits,
        ]),
      ].slice(0, 3)

      /*
       * Sécurité :
       * si Brain n'a retourné aucun ID exploitable,
       * on ne touche surtout pas au TOP 3.
       */
      if (idsConserves.length === 0) {
        setAllegementErreur(
          "Je n’ai pas pu relier cette proposition à tes priorités actuelles. Rien n’a été modifié."
        )
        return
      }

      const ok = await setTop3(
        user.id,
        idsConserves
      )

      if (!ok) {
        throw new Error(
          "La mise à jour du TOP 3 a échoué."
        )
      }

      const nouveauTop3 =
        await getTop3(user.id)

      setData((current) => ({
        ...current,
        top3: nouveauTop3 || [],
      }))

      console.log(
        '[HB+] Journée allégée validée :',
        {
          avant:
            (top3Actuel || []).map(
              (item) => item.id
            ),
          apres:
            (nouveauTop3 || []).map(
              (item) => item.id
            ),
        }
      )

      /*
       * La décision appartient maintenant à l'utilisatrice.
       * On entre dans le Dashboard avec le TOP 3 synchronisé.
       */
      onEntrer()
    } catch (error) {
      console.error(
        '[HB+] Erreur validation journée allégée :',
        error
      )

      setAllegementErreur(
        "La journée n’a pas été modifiée. Réessaie dans un instant."
      )
    } finally {
      setAllegementChargement(false)
    }
  }

  async function demanderJourneeAllegee() {
    if (!user?.id || allegementChargement) return

    setShowAllegement(true)
    setAllegementChargement(true)
    setAllegementErreur('')
    setPropositionAllegee(null)

    try {
      const contexte =
        await construireContexteBrain(user.id)

      const aujourdHui =
        new Date().toISOString().slice(0, 10)

      const evenementsAujourdhui =
        (data.evenements || [])
          .filter(
            (event) =>
              String(event.date || '').slice(0, 10) ===
              aujourdHui
          )
          .map((event) => ({
            id: event.id || null,
            titre:
              event.titre ||
              event.nom ||
              event.title ||
              'Rendez-vous',
            heure: event.heure || null,
          }))

      const priorites =
        (data.top3 || []).map((item) => ({
          id: item.id || null,
          titre:
            item.texte ||
            item.titre ||
            item.nom ||
            '',
          projet:
            item.projet_nom ||
            item.categorie ||
            null,
          traite: Boolean(
            item.traite ||
            item.completee
          ),
          score: Number(item.score || 0),
          deadline: item.deadline || null,
        }))

      const journee = {
        date: aujourdHui,

        rendez_vous:
          evenementsAujourdhui,

        nombre_rendez_vous:
          evenementsAujourdhui.length,

        nombre_priorites:
          priorites.length,

        priorites_terminees:
          priorites.filter(
            (item) => item.traite
          ).length,

        etat_utilisatrice:
          data.etatQuotidien
            ? {
                energie: {
                  valeur: Number(
                    data.etatQuotidien.energie
                  ),
                  minimum: 1,
                  maximum: 5,
                },
                humeur: {
                  valeur: Number(
                    data.etatQuotidien.humeur
                  ),
                  minimum: 1,
                  maximum: 5,
                },
                charge_mentale: {
                  valeur: Number(
                    data.etatQuotidien.charge_mentale
                  ),
                  minimum: 1,
                  maximum: 5,
                },
              }
            : null,
      }

      const resultat =
        await genererPropositionJourneeAllegee({
          contexte,
          journee,
          priorites,
        })

      if (!resultat) {
        setAllegementErreur(
          "Brain n’a pas réussi à préparer une proposition."
        )
        return
      }

      setPropositionAllegee(resultat)

    } catch (error) {
      console.error(
        '[HB+] Erreur préparation journée allégée :',
        error
      )

      setAllegementErreur(
        "Impossible de préparer la proposition pour le moment."
      )
    } finally {
      setAllegementChargement(false)
    }
  }

  async function basculerPriorite(idee) {
    const nouvelEtat = !idee.traite

    setData((current) => ({
      ...current,
      top3: current.top3.map((item) =>
        item.id === idee.id
          ? { ...item, traite: nouvelEtat }
          : item
      ),
    }))

    await mettreAJourIdee(idee.id, {
      traite: nouvelEtat,
    })
  }

  useEffect(() => {
    let vivant = true

    async function charger() {
      try {
        const [cx, ev, t3, projets, profil, etatQuotidien, derniereCloture] = await Promise.all([
          getContextesDeVie(user.id),
          getEvenements(user.id),
          getTop3(user.id),
          getProjets(user.id),
          getProfil(user.id),
          getEtatQuotidien(user.id),
          getDerniereCloture(user.id),
        ])

        const projetsActifs = (projets || []).filter((p) => !p.archive && p.statut !== 'Terminé')
        const tachesParProjet = await Promise.all(
          projetsActifs.map(async (projet) => {
            const taches = await getElementsProjet(projet.id)

            return (taches || []).map((tache) => ({
              ...tache,
              projet_id: projet.id,
              projet_nom: projet.nom || projet.titre || 'Projet',
            }))
          }),
        )

        if (vivant) {
          setData({
            contextes: cx || [],
            evenements: ev || [],
            top3: t3 || [],
            projets: projets || [],
            taches: tachesParProjet.flat(),
            profil: profil || null,
            etatQuotidien: etatQuotidien || null,
            derniereCloture: derniereCloture || null,
          })
        }
      } catch (error) {
        console.error('Erreur chargement briefing:', error)
      } finally {
        if (vivant) setChargement(false)
      }
    }

    if (user?.id) charger()
    return () => { vivant = false }
  }, [user?.id, versionTempsReel])

  useEffect(() => {
    if (
      !user?.id ||
      chargement
    ) {
      return
    }

    let vivant = true

    async function chargerBrain() {
      setBrainChargement(true)

      try {
        const contexte =
          await construireContexteBrain(
            user.id
          )

        if (!vivant) return

        const aujourdHui =
          new Date()
            .toISOString()
            .slice(0, 10)

        const evenementsAujourdhui =
          (data.evenements || [])
            .filter(
              (event) =>
                String(event.date || '')
                  .slice(0, 10) ===
                aujourdHui
            )
            .map((event) => ({
              titre:
                event.titre ||
                event.nom ||
                event.title ||
                'Rendez-vous',

              heure:
                event.heure ||
                null,
            }))

        const top3Jour =
          (data.top3 || [])
            .map((item) => ({
              texte:
                item.texte ||
                item.titre ||
                '',

              traite:
                Boolean(
                  item.traite ||
                  item.completee
                ),

              score:
                Number(
                  item.score || 0
                ),

              deadline:
                item.deadline ||
                null,
            }))

        const journee = {
          date:
            aujourdHui,

          top3:
            top3Jour,

          rendez_vous:
            evenementsAujourdhui,

          nombre_rendez_vous:
            evenementsAujourdhui.length,

          nombre_priorites:
            top3Jour.length,

          priorites_terminees:
            top3Jour.filter(
              (item) =>
                item.traite
            ).length,

          etat_utilisatrice: data.etatQuotidien
            ? {
                energie: {
                  valeur: Number(data.etatQuotidien.energie),
                  minimum: 1,
                  maximum: 5,
                },
                humeur: {
                  valeur: Number(data.etatQuotidien.humeur),
                  minimum: 1,
                  maximum: 5,
                },
                charge_mentale: {
                  valeur: Number(data.etatQuotidien.charge_mentale),
                  minimum: 1,
                  maximum: 5,
                },
              }
            : null,
        }

        /*
         * Continuité cognitive HB+ :
         * la clôture précédente peut transmettre un contexte utile
         * au briefing suivant.
         *
         * Ce relais est informatif uniquement :
         * il ne décide jamais du TOP 3.
         */
        const relaisPrecedent =
          data.derniereCloture?.statut === 'cloturee'
            ? {
                date:
                  data.derniereCloture.date || null,

                synthese:
                  data.derniereCloture.synthese_brain || null,

                passage_relais:
                  data.derniereCloture.passage_relais || null,

                energie_fin:
                  data.derniereCloture.energie_fin ?? null,

                charge_fin:
                  data.derniereCloture.charge_fin ?? null,
              }
            : null

        const resultat =
          await genererBriefingBrain({
            contexte: {
              ...contexte,
              relais_precedent: relaisPrecedent,
            },
            journee,
          })

        if (!vivant) return

        setBriefingBrain(
          resultat || null
        )

        if (resultat) {
        }
      } catch (error) {
        console.error(
          '[HB+] Erreur briefing intelligent :',
          error
        )

        if (vivant) {
          setBriefingBrain(null)
        }
      } finally {
        if (vivant) {
          setBrainChargement(false)
        }
      }
    }

    chargerBrain()

    return () => {
      vivant = false
    }
  }, [
    user?.id,
    chargement,
    data.top3,
    data.projets,
    data.evenements,
    data.etatQuotidien,
    data.derniereCloture,
  ])

  useTempsReel(
    user?.id,
    (table) => {

      setVersionTempsReel(
        (version) => version + 1
      )
    },
    [
      'idees',
      'idees_projets',
      'projets',
      'evenements',
      'contextes_de_vie',
      'decisions',
    ]
  )

  const prenom = data.profil?.prenom || user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const now = new Date()
  const aujourdHui = dateISO(now)
  const hier = dateISO(addDays(now, -1))
  const startDemain = new Date(`${dateISO(addDays(now, 1))}T00:00:00`)
  const finJ7 = new Date(`${dateISO(addDays(now, 7))}T23:59:59`)
  const debutJ8 = new Date(`${dateISO(addDays(now, 8))}T00:00:00`)
  const finJ15 = new Date(`${dateISO(addDays(now, 15))}T23:59:59`)

  const etat = etatDuJour(
    { contextes: data.contextes, evenements: data.evenements, top3: data.top3, prenom },
    maintenant(),
    aujourdHui,
  )

  const accent = ACC[etat.contexteActuel?.sphere] || ACC.neutre
  const modes = etat.resumeJournee.filter((s) => s.type === 'mode')

  const radarJ7 = useMemo(
    () => buildRadar(data.evenements, data.projets, startDemain, finJ7),
    [data.evenements, data.projets, aujourdHui],
  )

  const radarJ15 = useMemo(
    () => buildRadar(data.evenements, data.projets, debutJ8, finJ15),
    [data.evenements, data.projets, aujourdHui],
  )

  const enAttente = useMemo(
    () => data.taches.filter((t) => !t.completee && !['terminée','terminé'].includes(String(t.statut || '').toLowerCase()) && String(t.statut || t.statut_projet || '').toLowerCase().includes('attente')),
    [data.taches],
  )

  const faitsHier = useMemo(
    () => data.taches.filter((t) => {
      if (!(t.completee || ['terminée','terminé'].includes(String(t.statut || '').toLowerCase()))) return false
      const value = getTaskUpdatedDate(t)
      return value ? String(value).slice(0, 10) === hier : false
    }),
    [data.taches, hier],
  )

  const rdvAujourdhui = etat.momentsCles.length
  const priorites = data.top3 || []
  const totalActionsJour = priorites.length + rdvAujourdhui
  const prochaineBascule = etat.prochaineBascule

  let resumeExecutif =
    `Tu as ${priorites.length} priorité${priorites.length > 1 ? 's' : ''}`

  if (rdvAujourdhui > 0) {
    resumeExecutif +=
      ` et ${rdvAujourdhui} rendez-vous aujourd'hui.`
  } else {
    resumeExecutif +=
      ` et aucun rendez-vous aujourd'hui.`
  }

  let conseil =
    'Ton agenda est respirable : garde ton énergie pour ce qui fait avancer ton entreprise.'

  if (totalActionsJour >= 5) {
    conseil =
      'La journée est dense. Protège un vrai bloc de concentration et évite d’ajouter de nouvelles urgences.'
  } else if (prochaineBascule) {
    conseil =
      `Ton prochain changement de rythme est prévu à ${prochaineBascule.at}. Garde ce repère pour ne pas déborder.`
  }

  /*
   * Les faits restent calculés par HB+.
   * Brain ne fait qu'interpréter la situation.
   */
  const situationDuJour =
    briefingBrain?.situation ||
    resumeExecutif

  const capDuJour =
    briefingBrain?.cap ||
    conseil

  const pointAttention =
    briefingBrain?.risque ||
    briefingBrain?.attention ||
    (
      totalActionsJour >= 5
        ? `Tu cumules ${totalActionsJour} éléments importants aujourd’hui. Garde de la marge plutôt que de remplir chaque créneau.`
        : radarJ7.length >= 4
          ? `${radarJ7.length} éléments arrivent dans les 7 prochains jours. Rien d’alarmant, mais c’est le bon moment pour anticiper.`
          : 'Aucun signal de surcharge évident ce matin. Tu peux avancer sans chercher à remplir davantage ta journée.'
    )

  return (
    <main className="hb-briefing-page" style={{ '--briefing-accent': `rgb(${accent})`, '--briefing-accent-rgb': accent }}>
      <section className="hb-briefing-shell">
        <div className="hb-briefing-card">
          <header className="hb-briefing-header">
            <div>
              <span className="hb-briefing-eyebrow"><Sparkles size={14} /> Briefing du jour</span>
              <h1>Bonjour {prenom}.</h1>
              <p>Voici ce qui mérite ton attention aujourd’hui.</p>
            </div>
            <div className="hb-briefing-date">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
          </header>

          {chargement ? (
            <div className="hb-briefing-loading">HB+ rassemble les informations utiles…</div>
          ) : (
            <>
              <section className="hb-exec-summary">
                <div className="hb-section-icon"><Target size={20} /></div>
                <div>
                  <span className="hb-section-kicker">Situation du jour</span>
                  <h2>
                    {brainChargement
                      ? 'Brain regarde ta journée…'
                      : situationDuJour}
                  </h2>

                  <p>{capDuJour}</p>

                  {briefingBrain?.peut_attendre && (
                    <small className="hb-briefing-can-wait">
                      Peut attendre aujourd’hui · {briefingBrain.peut_attendre}
                    </small>
                  )}
                </div>
              </section>

              <div className="hb-briefing-grid hb-briefing-grid-main">
                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <Target size={18} />
                    <div><span>Ton cap</span><small>Les 3 sujets à protéger aujourd’hui</small></div>
                  </div>
                  <div className="hb-priority-list">
                    {priorites.length > 0 ? priorites.slice(0, 3).map((item, index) => (
                      <div className={`hb-priority-row ${item.traite ? 'is-done' : ''}`} key={item.id || index}>
                        <button
                          type="button"
                          className={`hb-priority-check ${item.traite ? 'is-checked' : ''}`}
                          onClick={() => basculerPriorite(item)}
                          aria-label={item.traite ? 'Rouvrir cette priorité' : 'Marquer cette priorité comme terminée'}
                        >
                          {item.traite ? '✓' : `0${index + 1}`}
                        </button>
                        <div>
                          <strong>{normaliseLabel(item)}</strong>
                          <small>{item.projet_nom || item.categorie || item.type || 'Priorité HB+'}</small>
                        </div>
                      </div>
                    )) : (
                      <p className="hb-empty">Aucune priorité définie pour aujourd’hui.</p>
                    )}
                  </div>
                </section>

                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <CalendarDays size={18} />
                    <div><span>Ta journée</span><small>Rythme et rendez-vous</small></div>
                  </div>
                  <div className="hb-timeline">
                    {[...modes, ...etat.momentsCles.map((m) => ({ heure: m.heure, texte: m.titre, type: 'evenement', passe: m.passe }))]
                      .filter((item) => item.heure)
                      .sort((a, b) => String(a.heure).localeCompare(String(b.heure)))
                      .map((item, index) => (
                        <div className={`hb-timeline-row ${item.passe ? 'is-past' : ''}`} key={`${item.heure}-${index}`}>
                          <span className="hb-timeline-time">{item.heure}</span>
                          <span className="hb-timeline-dot" />
                          <span>{item.texte}</span>
                        </div>
                      ))}
                    {modes.length === 0 && etat.momentsCles.length === 0 && <p className="hb-empty">Rien de bloqué dans ton agenda aujourd’hui.</p>}
                  </div>
                </section>
              </div>

              <section className="hb-radar-section">
                <div className="hb-panel-title hb-panel-title-wide">
                  <Radar size={19} />
                  <div><span>Radar</span><small>Ce qui approche avant que ça devienne urgent</small></div>
                </div>
                <div className="hb-radar-columns">
                  <RadarColumn title="Dans les 7 jours" items={radarJ7} />
                  <RadarColumn title="J+8 à J+15" items={radarJ15} />
                </div>
              </section>

              <div className="hb-briefing-grid">
                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <Inbox size={18} />
                    <div><span>En attente</span><small>Les sujets qui dépendent d’une réponse ou d’une validation</small></div>
                  </div>
                  {enAttente.length > 0 ? (
                    <div className="hb-compact-list">
                      {enAttente.slice(0, 5).map((item) => (
                        <div className="hb-compact-row" key={item.id}>
                          <div><strong>{normaliseLabel(item)}</strong><small>{item.projet_nom}</small></div>
                          <span>À suivre</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="hb-empty">Rien n’est actuellement marqué “En attente”.</p>}
                </section>

                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <CheckCircle2 size={18} />
                    <div><span>Depuis hier</span><small>La continuité de ton travail</small></div>
                  </div>
                  {faitsHier.length > 0 ? (
                    <div className="hb-yesterday-summary">
                      <strong>{faitsHier.length} action{faitsHier.length > 1 ? 's' : ''} terminée{faitsHier.length > 1 ? 's' : ''}</strong>
                      {faitsHier.slice(0, 4).map((item) => <span key={item.id}>✓ {normaliseLabel(item)}</span>)}
                    </div>
                  ) : (
                    <p className="hb-empty">Aucune action terminée hier n’est datée dans la base pour le moment.</p>
                  )}
                </section>
              </div>

              <section className="hb-attention-box">
                <TriangleAlert size={19} />
                <div>
                  <span>Point d’attention</span>
                  <p>{pointAttention}</p>

                  {briefingBrain?.niveau_charge && (
                    <small className="hb-briefing-charge">
                      Charge {briefingBrain.niveau_charge}
                      {briefingBrain.raison_charge
                        ? ` · ${briefingBrain.raison_charge}`
                        : ''}
                    </small>
                  )}
                </div>
              </section>

              {briefingBrain?.proposer_allegement && (
                <section className="hb-briefing-rhythm">
                  <div className="hb-briefing-rhythm-copy">
                    <span>Ton rythme aujourd’hui</span>

                    <strong>
                      Brain te propose une journée plus légère.
                    </strong>

                    <p>
                      {briefingBrain.raison_rythme ||
                        "Ta capacité semble plus limitée aujourd’hui. On peut protéger l’essentiel sans te demander d’en faire autant."}
                    </p>
                  </div>

                  {!showAllegement ? (
                    <button
                      type="button"
                      className="hb-btn-secondary"
                      onClick={demanderJourneeAllegee}
                    >
                      Voir la proposition
                    </button>
                  ) : (
                    <div className="hb-briefing-light-preview">
                      {allegementChargement ? (
                        <>
                          <span>Brain prépare ta journée</span>
                          <h3>
                            Je regarde ce qu’on peut alléger sans perdre l’essentiel…
                          </h3>
                        </>
                      ) : allegementErreur ? (
                        <>
                          <span>Proposition indisponible</span>
                          <p>{allegementErreur}</p>

                          <button
                            type="button"
                            className="hb-btn-secondary"
                            onClick={demanderJourneeAllegee}
                          >
                            Réessayer
                          </button>
                        </>
                      ) : propositionAllegee ? (
                        <>
                          <span>Proposition de Brain</span>

                          <h3>
                            {propositionAllegee.resume ||
                              "On protège l’essentiel et on crée de la marge."}
                          </h3>

                          <div className="hb-light-columns">
                            <LightColumn
                              title="À protéger"
                              items={propositionAllegee.a_proteger}
                              type="protect"
                            />

                            <LightColumn
                              title="À réduire"
                              items={propositionAllegee.a_reduire}
                              type="reduce"
                            />

                            <LightColumn
                              title="Peut attendre"
                              items={propositionAllegee.peut_attendre}
                              type="wait"
                            />
                          </div>

                          {propositionAllegee.attention && (
                            <div className="hb-light-attention">
                              <TriangleAlert size={17} />

                              <p>
                                {propositionAllegee.attention}
                              </p>
                            </div>
                          )}

                          <div className="hb-briefing-light-actions">
                            <button
                              type="button"
                              className="hb-btn-secondary"
                              onClick={() => {
                                setShowAllegement(false)
                                setPropositionAllegee(null)
                                setAllegementErreur('')
                              }}
                            >
                              Garder ma journée
                            </button>

                            <button
                              type="button"
                              className="hb-btn-primary"
                              onClick={validerJourneeAllegee}
                              disabled={allegementChargement}
                            >
                              {allegementChargement
                                ? 'Validation…'
                                : 'Valider cette journée'}
                            </button>
                          </div>
                        </>
                      ) : null}
                    </div>
                  )}
                </section>
              )}

              <footer className="hb-briefing-actions">
                <button
                  type="button"
                  className="hb-btn-primary"
                  onClick={onEntrer}
                >
                  C’est parti
                  <Clock3 size={16} />
                </button>
              </footer>
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function LightColumn({ title, items = [], type }) {
  return (
    <section className={`hb-light-column is-${type}`}>
      <h4>{title}</h4>

      {items.length > 0 ? (
        items.map((item, index) => (
          <div
            className="hb-light-item"
            key={item.id || `${type}-${index}`}
          >
            <strong>{item.titre}</strong>

            {item.raison && (
              <p>{item.raison}</p>
            )}

            {item.suggestion && (
              <small>
                Proposition · {item.suggestion}
              </small>
            )}
          </div>
        ))
      ) : (
        <p className="hb-empty">
          Rien ici.
        </p>
      )}
    </section>
  )
}

function RadarColumn({ title, items }) {
  return (
    <div className="hb-radar-column">
      <h3>{title}</h3>
      {items.length > 0 ? items.slice(0, 6).map((item) => (
        <div className="hb-radar-row" key={item.id}>
          <div className="hb-radar-date">
            <strong>{formatDate(item.date)}</strong>
            {item.heure && <span>{item.heure}</span>}
          </div>
          <div>
            <strong>{item.titre}</strong>
            <small>{item.type}</small>
          </div>
        </div>
      )) : <p className="hb-empty">Rien à signaler dans cette fenêtre.</p>}
    </div>
  )
}
