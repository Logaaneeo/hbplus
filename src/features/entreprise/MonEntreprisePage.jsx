import { useEffect, useMemo, useState } from 'react'
import '../../styles/pages/mon-entreprise-v5.css'
import {
  scorePrioriteProjet,
} from '../../services/projectPriorityService.js'
import { getDecisionsOuvertes } from '../../services/hbplusIntelligence.js'
import {
  getHistoriqueTop3Jour,
  getTop3,
  ajouterAuTop3,
  retirerDuTop3,
} from '../../db.js'
import { supabase } from '../../services/supabase/client.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'
const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, Number(n) || 0))
const labelProjet = (p) => p?.nom || p?.titre || p?.title || 'Projet'


function scoreProjet(project) {
  /*
   * Si ProjetsPage fournit déjà le score central,
   * on le consomme tel quel.
   *
   * Sinon on repasse par le même moteur central.
   */
  if (
    Number.isFinite(
      Number(project?.score)
    )
  ) {
    return Number(project.score)
  }

  return scorePrioriteProjet(
    project,
    Number(project?.nbIdees || 0)
  )
}



function GoalBand({
  top3 = [],
  projets = [],
  onOpenProject,
}) {
  const [projetsOpen, setProjetsOpen] = useState(false)

  function ouvrirProjet(projet) {
    setProjetsOpen(false)
    onOpenProject?.(projet)
  }

  return (
    <>
      <section
        className="me5-goal-band me5-top3-band"
        aria-label="Top 3 des projets"
      >
        <div className="me5-top3-band-head">

          <div>
            <span className="me5-kicker">
              PRIORITÉS
            </span>

            <h2 className="hb-type-t3">
              TOP 3 projets
            </h2>
          </div>

          <p>
            Les projets qui méritent ton attention maintenant.
          </p>

          <button
            type="button"
            className="me5-top3-see-all"
            onClick={() => setProjetsOpen(true)}
          >
            Voir les projets
            <span>→</span>
          </button>

        </div>

        <div className="me5-top3-band-list">

          {top3.length ? (
            top3.map((projet, index) => {

              const progression = clamp(
                projet?.progression ||
                projet?.progress
              )

              const score = scoreProjet(projet)

              return (
                <button
                  type="button"
                  className="me5-top3-band-project"
                  key={projet.id || index}
                  onClick={() => ouvrirProjet(projet)}
                >
                  <span className="me5-top3-band-rank">
                    0{index + 1}
                  </span>

                  <div className="me5-top3-band-project-main">

                    <strong>
                      {labelProjet(projet)}
                    </strong>

                    <div className="me5-top3-band-progress">
                      <i>
                        <b
                          style={{
                            width: `${progression}%`,
                          }}
                        />
                      </i>

                      <span>
                        {progression}%
                      </span>
                    </div>

                  </div>

                  <div className="me5-top3-band-score">
                    <strong>
                      {score.toFixed(1)}
                    </strong>

                    <small>
                      score
                    </small>
                  </div>

                  <span className="me5-top3-band-arrow">
                    →
                  </span>
                </button>
              )
            })
          ) : (
            <div className="me5-top3-band-empty">
              <strong>
                Aucun projet prioritaire.
              </strong>

              <span>
                Tes trois projets prioritaires apparaîtront ici.
              </span>
            </div>
          )}

        </div>
      </section>


      {projetsOpen && (
        <div
          className="me5-project-list-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setProjetsOpen(false)
            }
          }}
        >
          <section
            className="me5-project-list-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Mes projets"
          >

            <header className="me5-project-list-header">

              <div>
                <span className="me5-kicker">
                  MES PROJETS CLIENTS
                </span>

                <h2 className="hb-type-t3">
                  Mes projets
                </h2>

                <p>
                  {top3.length} projet
                  {top3.length > 1 ? 's' : ''} actif
                  {top3.length > 1 ? 's' : ''}
                </p>
              </div>

              <button
                type="button"
                className="me5-project-list-close"
                onClick={() => setProjetsOpen(false)}
                aria-label="Fermer"
              >
                ×
              </button>

            </header>


            <div className="me5-project-list-content">

              {projets.length ? (
                projets.map((projet, index) => {

                  const progression = clamp(
                    projet?.progression ||
                    projet?.progress
                  )

                  const score = scoreProjet(projet)

                  return (
                    <button
                      type="button"
                      className="me5-project-list-row"
                      key={projet.id || index}
                      onClick={() => ouvrirProjet(projet)}
                    >

                      <span className="me5-project-list-number">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="me5-project-list-main">

                        <div className="me5-project-list-title">
                          <strong>
                            {labelProjet(projet)}
                          </strong>

                          <span>
                            {projet?.statut || 'Actif'}
                          </span>
                        </div>

                        <div className="me5-project-list-progress">
                          <i>
                            <b
                              style={{
                                width: `${progression}%`,
                              }}
                            />
                          </i>

                          <small>
                            {progression}%
                          </small>
                        </div>

                      </div>

                      <div className="me5-project-list-score">
                        <strong>
                          {score.toFixed(1)}
                        </strong>

                        <small>
                          score
                        </small>
                      </div>

                      <span className="me5-project-list-arrow">
                        →
                      </span>

                    </button>
                  )
                })
              ) : (
                <div className="me5-project-list-empty">
                  Aucun projet actif.
                </div>
              )}

            </div>

          </section>
        </div>
      )}
    </>
  )
}


function ReconsiderPanel({ user, top3Actuel, setTop3Actuel }) {
  const [
    elements,
    setElements,
  ] = useState([])

  const [
    chargement,
    setChargement,
  ] = useState(true)

  const [
    remplacement,
    setRemplacement,
  ] = useState(null)



  /*
   * ==========================================================
   * PRIORITÉS À RECONSIDÉRER
   * ==========================================================
   *
   * Une priorité apparaît ici si :
   *
   * - elle a appartenu au TOP 3 aujourd'hui ;
   * - elle a été terminée ;
   * - elle est sortie du TOP 3 ;
   * - elle est ensuite redevenue active ;
   * - elle n'est pas actuellement dans le TOP 3.
   *
   * On ne réinjecte JAMAIS automatiquement une priorité
   * dans le TOP 3.
   */


  function cleIgnoree(
    ideeId
  ) {
    return [
      'hb-reconsider',
      user?.id || 'anonymous',
      dateLocaleKey(),
      ideeId,
    ].join(':')
  }


  function estIgnoree(
    ideeId
  ) {
    try {
      return (
        window.localStorage.getItem(
          cleIgnoree(ideeId)
        ) === '1'
      )
    } catch {
      return false
    }
  }


  async function chargerAReconsiderer() {
    if (!user?.id) {
      setElements([])
      setTop3Actuel([])
      setChargement(false)
      return
    }

    setChargement(true)

    try {
      const [
        historique,
        top3,
      ] =
        await Promise.all([
          getHistoriqueTop3Jour(
            user.id
          ),

          getTop3(
            user.id
          ),
        ])


      setTop3Actuel(
        top3 || []
      )


      /*
       * On cherche uniquement les priorités réellement
       * terminées puis sorties du TOP 3 aujourd'hui.
       */

      const candidats =
        (historique || []).filter(
          (ligne) =>
            ligne?.idee_id != null &&
            ligne?.terminee_at &&
            ligne?.sortie_at
        )


      if (!candidats.length) {
        setElements([])
        return
      }


      const ids =
        [
          ...new Set(
            candidats.map(
              (ligne) =>
                String(ligne.idee_id)
            )
          ),
        ]


      const {
        data: idees,
        error,
      } =
        await supabase
          .from('idees')
          .select(
            'id, texte, statut, traite, archive, est_top3'
          )
          .in(
            'id',
            ids
          )


      if (error) {
        console.error(
          '[HB+] À reconsidérer :',
          error
        )

        setElements([])
        return
      }


      /*
       * Une idée terminée historiquement mais actuellement
       * ACTIVE correspond à une réouverture.
       */

      const ouvertes =
        (idees || []).filter(
          (idee) => {

            const active =
              idee.traite !== true &&
              idee.statut !== 'Terminée' &&
              idee.statut !== 'Terminé' &&
              idee.archive !== true


            const horsTop3 =
              idee.est_top3 !== true


            return (
              active &&
              horsTop3 &&
              !estIgnoree(
                idee.id
              )
            )
          }
        )


      /*
       * Enrichissement avec le projet lié.
       */

      if (!ouvertes.length) {
        setElements([])
        return
      }


      const {
        data: liens,
      } =
        await supabase
          .from('idees_projets')
          .select(
            'idee_id, projet_id'
          )
          .in(
            'idee_id',
            ouvertes.map(
              (idee) =>
                idee.id
            )
          )


      const projetIds =
        [
          ...new Set(
            (liens || [])
              .map(
                (lien) =>
                  lien.projet_id
              )
              .filter(Boolean)
          ),
        ]


      let projets = []

      if (projetIds.length) {
        const {
          data,
        } =
          await supabase
            .from('projets')
            .select(
              'id, nom'
            )
            .in(
              'id',
              projetIds
            )

        projets =
          data || []
      }


      const projetParId =
        new Map(
          projets.map(
            (projet) => [
              String(projet.id),
              projet,
            ]
          )
        )


      const lienParIdee =
        new Map(
          (liens || []).map(
            (lien) => [
              String(lien.idee_id),
              lien,
            ]
          )
        )


      setElements(
        ouvertes.map(
          (idee) => {

            const lien =
              lienParIdee.get(
                String(idee.id)
              )

            const projet =
              lien?.projet_id
                ? projetParId.get(
                    String(
                      lien.projet_id
                    )
                  )
                : null

            return {
              ...idee,
              projet,
            }
          }
        )
      )

    } finally {
      setChargement(false)
    }
  }


  useEffect(() => {
    let actif = true

    const lancerChargement = async () => {
      await Promise.resolve()

      if (!actif) return

      await chargerAReconsiderer()
    }

    lancerChargement()

    return () => {
      actif = false
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])


  /*
   * ==========================================================
   * À RECONSIDÉRER → REALTIME
   * ==========================================================
   *
   * Le panneau dépend de :
   * - idees ;
   * - idees_projets ;
   * - projets ;
   * - top3_journalier.
   *
   * Toute mutation de ces sources doit déclencher
   * une relecture depuis Supabase.
   */
  useTempsReel(
    user?.id,
    (table) => {
      if (
        table === 'idees' ||
        table === 'idees_projets' ||
        table === 'projets' ||
        table === 'top3_journalier'
      ) {
        chargerAReconsiderer()
      }
    },
    [
      'idees',
      'idees_projets',
      'projets',
      'top3_journalier',
    ]
  )


  function laisserAinsi(
    idee
  ) {
    try {
      window.localStorage.setItem(
        cleIgnoree(idee.id),
        '1'
      )
    } catch {
      // Le signal disparaît quand même pour cette session.
    }

    setElements(
      (actuels) =>
        actuels.filter(
          (item) =>
            String(item.id) !==
            String(idee.id)
        )
    )
  }


  async function reprioriser(
    idee
  ) {
    const courant =
      await getTop3(
        user.id
      )


    setTop3Actuel(
      courant || []
    )


    /*
     * Une place est libre :
     * aucune autre priorité n'est déplacée.
     */

    if (
      (courant || []).length < 3
    ) {
      const resultat =
        await ajouterAuTop3(
          user.id,
          idee.id
        )

      if (resultat) {
        setElements(
          (actuels) =>
            actuels.filter(
              (item) =>
                String(item.id) !==
                String(idee.id)
            )
        )
      }

      return
    }


    /*
     * TOP 3 plein :
     * l'utilisatrice choisit explicitement
     * ce qu'elle souhaite remplacer.
     */

    setRemplacement(
      idee
    )
  }


  async function remplacerPriorite(
    anciennePriorite
  ) {
    if (
      !remplacement ||
      !anciennePriorite
    ) {
      return
    }


    const retire =
      await retirerDuTop3(
        user.id,
        anciennePriorite.id
      )


    if (!retire) {
      return
    }


    const ajoute =
      await ajouterAuTop3(
        user.id,
        remplacement.id
      )


    if (!ajoute) {
      /*
       * Cas défensif :
       * si l'ajout échoue après le retrait,
       * on remet l'ancienne priorité.
       */

      await ajouterAuTop3(
        user.id,
        anciennePriorite.id
      )

      return
    }


    setElements(
      (actuels) =>
        actuels.filter(
          (item) =>
            String(item.id) !==
            String(remplacement.id)
        )
    )


    setTop3Actuel(
      ajoute || []
    )

    setRemplacement(null)
  }


  return (
    <>
      <section
        className="me5-panel me5-reconsider"
        aria-label="À reconsidérer"
      >

        <div className="me5-panel-head">

          <div>
            <span className="me5-kicker">
              MES PROJETS CLIENTS
            </span>

            <h2 className="hb-type-t3">
              À reconsidérer
            </h2>
          </div>

          <span
            className={`me5-reconsider-count ${
              elements.length
                ? 'has-items'
                : ''
            }`}
          >
            {elements.length}
          </span>

        </div>


        <p className="me5-reconsider-intro">
          Des priorités que tu avais jugées importantes
          et qui demandent à nouveau ton attention.
        </p>


        {chargement ? (

          <div className="me5-reconsider-empty">
            Vérification en cours…
          </div>

        ) : elements.length ? (

          <div className="me5-reconsider-list">

            {elements.map(
              (idee) => (

                <article
                  className="me5-reconsider-item"
                  key={idee.id}
                >

                  <div className="me5-reconsider-icon">
                    ↩
                  </div>


                  <div className="me5-reconsider-main">

                    <span>
                      PRIORITÉ ROUVERTE
                    </span>

                    <strong>
                      {idee.texte ||
                        'Action sans titre'}
                    </strong>

                    <p>
                      {idee.projet?.nom
                        ? `Projet · ${idee.projet.nom}`
                        : 'Faisait partie de ton TOP 3 aujourd’hui'}
                    </p>

                    {idee.projet?.nom && (
                      <small>
                        Faisait partie de ton TOP 3 aujourd’hui
                      </small>
                    )}

                  </div>


                  <div className="me5-reconsider-actions">

                    <button
                      type="button"
                      className="is-secondary"
                      onClick={() =>
                        laisserAinsi(
                          idee
                        )
                      }
                    >
                      Laisser ainsi
                    </button>

                    <button
                      type="button"
                      className="is-primary"
                      onClick={() =>
                        reprioriser(
                          idee
                        )
                      }
                    >
                      Reprioriser
                      <span>→</span>
                    </button>

                  </div>

                </article>
              )
            )}

          </div>

        ) : (

          <div className="me5-reconsider-empty is-clear">

            <span>✓</span>

            <div>
              <strong>
                Rien à reconsidérer.
              </strong>

              <p>
                Tes priorités restent cohérentes avec
                les décisions prises aujourd’hui.
              </p>
            </div>

          </div>

        )}

      </section>


      {remplacement && (

        <div
          className="me5-reconsider-backdrop"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setRemplacement(null)
            }
          }}
        >

          <section
            className="me5-reconsider-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Reprioriser"
          >

            <header>

              <div>
                <span className="me5-kicker">
                  TOP 3 COMPLET
                </span>

                <h3>
                  Quelle priorité remplacer ?
                </h3>
              </div>

              <button
                type="button"
                onClick={() =>
                  setRemplacement(null)
                }
                aria-label="Fermer"
              >
                ×
              </button>

            </header>


            <p>
              <strong>
                {remplacement.texte}
              </strong>
              {' '}
              mérite à nouveau ton attention.
              Choisis ce qui quitte ton TOP 3 actuel.
            </p>


            <div className="me5-reconsider-modal-list">

              {top3Actuel.map(
                (priorite, index) => (

                  <button
                    type="button"
                    key={priorite.id}
                    onClick={() =>
                      remplacerPriorite(
                        priorite
                      )
                    }
                  >

                    <span>
                      0{index + 1}
                    </span>

                    <strong>
                      {priorite.texte ||
                        'Priorité'}
                    </strong>

                    <small>
                      Remplacer
                    </small>

                  </button>
                )
              )}

            </div>

          </section>

        </div>

      )}

    </>
  )
}


function EmailsPanel({
  user,
}) {
  const [decisions, setDecisions] =
    useState([])

  const [decisionActive, setDecisionActive] =
    useState(null)

  async function chargerDecisions() {
    if (!user?.id) {
      setDecisions([])
      return
    }

    const data =
      await getDecisionsOuvertes(user.id)

    // Mon Entreprise ne montre que les décisions professionnelles.
    setDecisions(
      (data || []).filter(
        (decision) =>
          (decision.sphere || 'pro') === 'pro'
      )
    )
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      chargerDecisions()
    }, 0)

    return () => clearTimeout(timer)
    // chargerDecisions dépend uniquement de user?.id ici.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const items = [...decisions].sort(
    (a, b) =>
      String(b.created_at || '').localeCompare(
        String(a.created_at || '')
      )
  )

  return (
    <>
      
      {decisionActive && (
        <DecisionFlow
          user={user}
          decision={decisionActive}

          onClose={() =>
            setDecisionActive(null)
          }

          onDone={async () => {
            setDecisionActive(null)
            await chargerDecisions()
          }}
        />
      )}
    </>
  )
}




function VisionPlaceholder() {
  // Fonction conservée mais masquée dans Mes projets clients.
  return null
}


export default function MonEntreprisePage({
user,
  entreprise = {},
  projets = [],
  onNavigate,
  onOpenProject,
  onCreateProject,
}) {

  // ==========================================================
  // TOP 3 CENTRAL - source unique de vérité
  // ==========================================================

  const [
    top3Actuel,
    setTop3Actuel,
  ] = useState([])


  // ==========================================================
  // SOURCE UNIQUE DU TOP 3
  // ==========================================================
  // Le TOP 3 provient de la source centrale top3_journalier.
  // Cette même donnée est utilisée par GoalBand et
  // ReconsiderPanel.




  const actifs = useMemo(
    () =>
      projets
        .filter(
          (p) =>
            !p.archive &&
            !['terminé', 'terminée'].includes(
              String(p.statut || '').toLowerCase()
            )
        )
        .sort((a, b) => scoreProjet(b) - scoreProjet(a)),
    [projets]
  )

  const projetsInternes = useMemo(
    () =>
      actifs.filter(
        projet =>
          projet?.crm_opportunite_id == null
      ),
    [actifs]
  )

  const projetsClients = useMemo(
    () =>
      actifs.filter(
        projet =>
          projet?.crm_opportunite_id != null
      ),
    [actifs]
  )

  const [opportunitesParId, setOpportunitesParId] =
    useState({})

  useEffect(() => {
    let actif = true

    async function chargerOpportunitesProjets() {
      const ids = [
        ...new Set(
          projetsClients
            .map(
              projet =>
                projet?.crm_opportunite_id
            )
            .filter(
              id => id != null
            )
        ),
      ]

      if (!ids.length) {
        if (actif) {
          setOpportunitesParId({})
        }
        return
      }

      const { data, error } =
        await supabase
          .from('crm_opportunites')
          .select(
            'id, prestation, qualification'
          )
          .in('id', ids)

      if (error) {
        console.error(
          '[HB+] Chargement opportunités projets clients :',
          error
        )
        return
      }

      if (!actif) return

      setOpportunitesParId(
        Object.fromEntries(
          (data || []).map(
            opportunite => [
              String(opportunite.id),
              opportunite,
            ]
          )
        )
      )
    }

    chargerOpportunitesProjets()

    return () => {
      actif = false
    }
  }, [projetsClients])

  const avgProgress = actifs.length
    ? Math.round(
        actifs.reduce(
          (sum, p) => sum + clamp(p.progression || p.progress),
          0
        ) / actifs.length
      )
    : 0

  return (
    <main className="me5-page">
      <div className="me5-shell">

        <header className="me5-hero">
          <div className="me5-hero-left">
            <span className="me5-kicker">MES PROJETS CLIENTS</span>

            <h1 className="hb-type-t2">
              {entreprise?.nom ||
                entreprise?.raison_sociale ||
                'Mes projets clients'}
            </h1>


            <p>
              Pilote ton entreprise,
              <br />
              garde le cap et fais avancer
              <br />
              ce qui compte vraiment.
            </p>
          </div>

          <div className="me5-hero-right">
            <button
              type="button"
              className="me5-new-project"
              onClick={onCreateProject}
            >
              ＋ Nouveau projet
            </button>

            <div className="me5-stat-grid">
              <div>
                <strong>{actifs.length}</strong>
                <small>Projets actifs</small>
              </div>

              <div>
                <strong>{actifs.filter((p) => scoreProjet(p) >= 8).length}</strong>
                <small>À pousser</small>
              </div>

              <div>
                <strong>{avgProgress}%</strong>
                <small>Avancement moyen</small>
              </div>
            </div>
          </div>
        </header>

        {/* HB+ CRM FOCUS -
            Ancien GoalBand des projets internes mis en sommeil.
        */}

        <section className="me5-project-spaces">
          {/* HB+ CRM FOCUS -
              Ancienne colonne PILOTAGE / projets internes mise en sommeil.
          */}

          <div className="me5-project-space is-client">
            <div className="me5-project-space-head">
              <div>
                <span className="me5-kicker">
                  CLIENTS
                </span>

                <h2 className="hb-type-t3">
                  Mes projets clients
                </h2>

                <p>
                  Les missions créées depuis
                  tes opportunités CRM.
                </p>
              </div>

              <span className="me5-client-project-count">
                {projetsClients.length}
              </span>
            </div>

            <div className="me5-client-project-table-wrap">
              {projetsClients.length ? (
                <table className="me5-client-project-table">
                  <thead>
                    <tr>
                      <th>N° opportunité</th>
                      <th>Opportunité</th>
                      <th>Projet client</th>
                      <th>Avancement</th>
                    </tr>
                  </thead>

                  <tbody>
                    {projetsClients.map(
                      (projet, index) => {
                        const progression = clamp(
                          projet?.progression ||
                            projet?.progress
                        )

                        const opportunityId =
                          projet?.crm_opportunite_id

                        const opportunite =
                          opportunitesParId[
                            String(opportunityId)
                          ]

                        const nomOpportunite =
                          opportunite?.prestation ||
                          'Opportunité commerciale'

                        return (
                          <tr
                            key={
                              projet.id ||
                              `client-${index}`
                            }
                          >
                            <td>
                              <button
                                type="button"
                                className="me5-opportunity-link"
                                onClick={() =>
                                  onNavigate?.(
                                    'crm',
                                    {
                                      opportunityId,
                                    }
                                  )
                                }
                              >
                                #{opportunityId}
                              </button>
                            </td>

                            <td>
                              <strong className="me5-opportunity-name">
                                {nomOpportunite}
                              </strong>
                            </td>

                            <td>
                              <button
                                type="button"
                                className="me5-project-name-link"
                                onClick={() =>
                                  onOpenProject?.(
                                    projet
                                  )
                                }
                              >
                                {labelProjet(projet)}
                              </button>
                            </td>

                            <td>
                              <div className="me5-table-progress">
                                <span>
                                  <i
                                    style={{
                                      width:
                                        `${progression}%`,
                                    }}
                                  />
                                </span>

                                <strong>
                                  {progression} %
                                </strong>
                              </div>
                            </td>
                          </tr>
                        )
                      }
                    )}
                  </tbody>
                </table>
              ) : (
                <div className="me5-business-project-empty">
                  <strong>
                    Aucun projet client actif.
                  </strong>

                  <p>
                    Les projets créés depuis
                    tes opportunités CRM
                    apparaîtront ici.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="me5-main-grid">
          {/* HB+ CRM FOCUS - À reconsidérer mis en sommeil */}

          <EmailsPanel
            user={user}
          />

          <VisionPlaceholder />
        </section>

      </div>


</main>
  )
}
