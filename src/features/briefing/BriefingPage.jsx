import {
  useEffect,
  useState } from 'react'
import {
  Sparkles,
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
} from '../../db.js'
import { maintenant } from '../../utils/contexteEngine.js'
import { etatDuJour } from '../../utils/etatDuJour.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'
import { construireContexteBrain } from '../../services/brain/brainContextService.js'
import {
  genererBriefingBrain,
} from '../../services/brain/briefingService.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import { loadCRM } from '../crm/crmService.js'
import {
  getCommercialAttention,
} from '../../services/commercialAttentionService.js'

import {
  mettreAJourIdeeEtSynchroniserProjet,
  terminerIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
import './briefing.css'

const ACC = { perso: '226,109,143', pro: '139,123,240', neutre: '139,123,240' }

function dateISO(date) {
  return dateLocaleKey(date)
}



function normaliseLabel(item) {
  return item?.texte || item?.titre || item?.nom || item?.title || 'Élément à suivre'
}




export default function BriefingPage({
 user, onEntrer }) {

  const [chargement, setChargement] = useState(true)
  const [briefingBrain, setBriefingBrain] = useState(null)
  const [brainChargement, setBrainChargement] = useState(false)
  const [versionTempsReel, setVersionTempsReel] = useState(0)
  // Le briefing est présenté une seule fois par jour.
  // Dès son premier affichage, il est considéré comme vu.
  useEffect(() => {
    if (!user?.id) return

    const key =
      `hb-briefing-vu-${user.id}-${new Date().toDateString()}`

    try {
      localStorage.setItem(key, '1')
    } catch {
      // localStorage indisponible : on laisse l'app fonctionner.
    }
  }, [user?.id])

  const [data, setData] = useState({
    contextes: [],
    evenements: [],
    top3: [],
    projets: [],
    taches: [],
    profil: null,
    etatQuotidien: null,
    derniereCloture: null,
    attentionCommerciale: [],
  })


  async function basculerPriorite(idee) {
    const estTerminee =
      idee.traite === true ||
      idee.completee === true ||
      ['terminée', 'terminé'].includes(
        String(idee.statut || '').toLowerCase()
      )

    /*
     * TERMINER
     *
     * Une priorité terminée depuis le Briefing
     * suit exactement la même règle métier
     * que depuis Projet ou Dashboard :
     *
     * - objet central terminé
     * - sortie du TOP 3 actif
     * - historique quotidien fermé
     */
    if (!estTerminee) {
      setData((current) => ({
        ...current,
        top3: current.top3.filter(
          (item) =>
            String(item.id) !==
            String(idee.id)
        ),
      }))

      await terminerIdeeEtSynchroniserProjet(
        user.id,
        idee.id,
        {
          raison_sortie:
            'Priorité terminée depuis le briefing - place libérée dans le TOP 3 actif.',
        }
      )

      return
    }

    /*
     * ROUVRIR
     *
     * Réouvrir une tâche ne la remet jamais
     * automatiquement dans le TOP 3.
     */
    await mettreAJourIdeeEtSynchroniserProjet(
      idee.id,
      {
        traite: false,
        statut: 'Active',
        est_top3: false,
      }
    )

    setData((current) => ({
      ...current,

      /*
       * On ne la réinjecte pas artificiellement
       * dans current.top3 si elle en était sortie.
       *
       * Le prochain chargement / choix utilisateur
       * décidera de sa place éventuelle.
       */
      top3: current.top3.map((item) =>
        String(item.id) === String(idee.id)
          ? {
              ...item,
              traite: false,
              statut: 'Active',
            }
          : item
      ),
    }))
  }

  useEffect(() => {
    let vivant = true

    async function charger() {
      try {
        const [
          cx,
          ev,
          t3,
          projets,
          profil,
          etatQuotidien,
          derniereCloture,
          crm,
        ] = await Promise.all([
          getContextesDeVie(user.id),
          getEvenements(user.id),
          getTop3(user.id),
          getProjets(user.id),
          getProfil(user.id),
          getEtatQuotidien(user.id),
          getDerniereCloture(user.id),

          /*
           * Le CRM enrichit le Briefing mais ne doit jamais
           * empêcher son ouverture.
           */
          loadCRM().catch((error) => {
            console.warn(
              '[HB+] CRM indisponible pour le briefing :',
              error
            )

            return null
          }),
        ])

        const attentionCommerciale =
          crm
            ? getCommercialAttention({
                ...crm,
                now: new Date(),
              })
            : []

        /*
         * Affichage rapide :
         * les données essentielles sont disponibles,
         * donc on ouvre immédiatement le briefing.
         */
        if (vivant) {
          setData({
            contextes: cx || [],
            evenements: ev || [],
            top3: t3 || [],
            projets: projets || [],
            taches: [],
            profil: profil || null,
            etatQuotidien: etatQuotidien || null,
            derniereCloture: derniereCloture || null,
            attentionCommerciale,
          })

          setChargement(false)
        }

        /*
         * Les tâches détaillées des projets ne bloquent
         * plus l'ouverture du briefing.
         */
        const projetsActifs =
          (projets || []).filter(
            (p) =>
              !p.archive &&
              p.statut !== 'Terminé'
          )

        Promise.all(
          projetsActifs.map(async (projet) => {
            const taches =
              await getElementsProjet(projet.id)

            return (taches || []).map((tache) => ({
              ...tache,
              projet_id: projet.id,
              projet_nom:
                projet.nom ||
                projet.titre ||
                'Projet',
            }))
          })
        )
          .then((tachesParProjet) => {
            if (!vivant) return

            setData((current) => ({
              ...current,
              taches: tachesParProjet.flat(),
            }))
          })
          .catch((error) => {
            console.warn(
              '[HB+] Chargement secondaire des tâches :',
              error
            )
          })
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

          /*
           * Brain reçoit uniquement les signaux commerciaux
           * déjà qualifiés par le moteur métier HB+.
           *
           * Il peut les synthétiser et les contextualiser,
           * mais il n'a pas à reconstruire les règles CRM.
           */
          attention_commerciale:
            (data.attentionCommerciale || [])
              .map((item) => ({
                type:
                  item.type || null,

                severite:
                  item.severity || null,

                titre:
                  item.title || '',

                raison:
                  item.reason || '',

                echeance:
                  item.dueAt || null,

                avec_heure:
                  item.hasTime === true,

                opportunite_id:
                  item.opportunityId ??
                  item.recordId ??
                  null,

                action_id:
                  item.actionId ?? null,
              })),

          nombre_attentions_commerciales:
            (data.attentionCommerciale || [])
              .length,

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
    data.attentionCommerciale,
    data.projets,
    data.evenements,
    data.etatQuotidien,
    data.derniereCloture,
  ])

  useTempsReel(
    user?.id,
    () => {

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
  const etat = etatDuJour(
    { contextes: data.contextes, evenements: data.evenements, top3: data.top3, prenom },
    maintenant(),
    aujourdHui,
  )

  const accent = ACC[etat.contexteActuel?.sphere] || ACC.neutre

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


  const repriseHier =
    data.derniereCloture?.statut === 'cloturee'
      ? (
          data.derniereCloture.passage_relais ||
          data.derniereCloture.synthese_brain ||
          null
        )
      : null
  return (
    <main
      className="hb-briefing-page hb-briefing-page--simple"
      style={{
        '--briefing-accent':
          `rgb(${accent})`,
        '--briefing-accent-rgb':
          accent,
      }}
    >

      <section className="hb-briefing-shell">

        <div className="hb-briefing-card hb-briefing-simple-card">


          {/* ==================================================
              HEADER
              ================================================== */}

          <header className="hb-briefing-header hb-briefing-simple-header">

            <div>

              <span className="hb-briefing-eyebrow">
                <Sparkles size={13} />
                Briefing du jour
              </span>

              <h1 className="hb-type-t1">
                Bonjour {prenom}.
              </h1>

              <p>
                Voilà ce qui compte aujourd’hui.
              </p>

            </div>


            <div className="hb-briefing-date">

              {new Date().toLocaleDateString(
                'fr-FR',
                {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                }
              )}

            </div>

          </header>

          {chargement ? (

            <div className="hb-briefing-loading">
              HB+ prépare ta journée…
            </div>

          ) : (

            <>


              {/* ==================================================
                  BRAIN
                  ================================================== */}

              <section className="hb-briefing-brain-simple">

                <div className="hb-briefing-brain-badge">
                  <Sparkles size={14} />
                  <span>Brain</span>
                </div>


                <div className="hb-briefing-brain-copy">

                  <strong>

                    {brainChargement
                      ? 'Je regarde ta journée…'
                      : situationDuJour}

                  </strong>


                  {!brainChargement && (
                    <p>
                      {capDuJour}
                    </p>
                  )}

                </div>

              </section>



              {/* ==================================================
                  TOP 3 + AGENDA
                  ================================================== */}

              <div className="hb-briefing-simple-grid">


                {/* TOP 3 */}

                <section className="hb-briefing-simple-section">

                  <div className="hb-briefing-simple-title">

                    <span>
                      Ton TOP 3
                    </span>

                    <small>
                      Ce que tu protèges aujourd’hui
                    </small>

                  </div>


                  <div className="hb-priority-list">

                    {priorites.length > 0 ? (

                      priorites
                        .slice(0, 3)
                        .map(
                          (item, index) => (

                            <div
                              className={
                                `hb-priority-row ${
                                  item.traite
                                    ? 'is-done'
                                    : ''
                                }`
                              }
                              key={
                                item.id ||
                                index
                              }
                            >

                              <button
                                type="button"
                                className={
                                  `hb-priority-check ${
                                    item.traite
                                      ? 'is-checked'
                                      : ''
                                  }`
                                }

                                onClick={() =>
                                  basculerPriorite(
                                    item
                                  )
                                }

                                aria-label={
                                  item.traite
                                    ? 'Rouvrir cette priorité'
                                    : 'Marquer cette priorité comme terminée'
                                }
                              >

                                {item.traite
                                  ? '✓'
                                  : `0${index + 1}`}

                              </button>


                              <div>

                                <strong>
                                  {normaliseLabel(
                                    item
                                  )}
                                </strong>

                                <small>
                                  {item.projet_nom ||
                                    item.categorie ||
                                    item.type ||
                                    'Priorité HB+'}
                                </small>

                              </div>

                            </div>

                          )
                        )

                    ) : (

                      <p className="hb-empty">
                        Aucune priorité définie pour aujourd’hui.
                      </p>

                    )}

                  </div>

                </section>



                {/* AUJOURD'HUI */}

</div>



              {/* ==================================================
                  RELAIS D'HIER
                  uniquement s'il y a vraiment quelque chose
                  ================================================== */}

              {repriseHier && (

                <section className="hb-briefing-reprise">

                  <span>
                    À reprendre
                  </span>

                  <p>
                    {repriseHier}
                  </p>

                </section>

              )}




              {/* ==================================================
                  ENTRER
                  ================================================== */}

              <div className="hb-briefing-simple-actions">

                <button
                  type="button"
                  className="hb-btn-primary"
                  onClick={onEntrer}
                >
                  Commencer ma journée
                  <span>→</span>
                </button>

              </div>

            </>

          )}

        </div>

      </section>

    </main>
  )

}
