import {
  useEffect,
  useMemo,
  useState,
} from 'react'

import { supabase } from '../../services/supabase/client.js'

import {
  demanderAssistantBrain,
} from '../../services/brain/assistantService.js'

import '../../styles/components/help-assistant.css'


const CHOIX = [
  {
    id: 'brain',
    badge: 'IA',
    titre: 'Poser une question',
    sousTitre:
      'Brain t’aide directement depuis HB+.',
  },
  {
    id: 'support',
    badge: 'SAV',
    titre: 'Contacter l’équipe',
    sousTitre:
      'Une question, un problème ou besoin d’aide.',
  },
  {
    id: 'idee',
    badge: 'IDÉE',
    titre: 'Soumettre une idée',
    sousTitre:
      'Propose une amélioration pour HB+.',
  },
  {
    id: 'bug',
    badge: 'BUG',
    titre: 'Signaler un bug',
    sousTitre:
      'Quelque chose ne fonctionne pas comme prévu.',
  },
]


function Champ({
  label,
  children,
}) {
  return (
    <label className="hb-help-field">
      <span>{label}</span>
      {children}
    </label>
  )
}


export default function HelpAssistantBubble({
  user,
  pageActuelle = 'HB+',
}) {

  const [ouverte, setOuverte] =
    useState(false)

  const [vue, setVue] =
    useState('menu')

  const [message, setMessage] =
    useState('')

  const [conversation, setConversation] =
    useState([])

  useEffect(() => {
    if (!user?.id) return undefined

    let actif = true

    async function chargerConversationBrain() {
      const { data, error } =
        await supabase
          .from('brain_messages')
          .select('role, texte, created_at')
          .eq('utilisateur_id', user.id)
          .order('created_at', {
            ascending: false,
          })
          .limit(40)

      if (!actif) return

      if (error) {
        console.error(
          '[HB+] Chargement historique Brain :',
          error
        )
        return
      }

      const historique =
        [...(data || [])]
          .reverse()
          .map((item) => ({
            role:
              item.role === 'brain'
                ? 'brain'
                : 'user',
            texte: item.texte || '',
          }))

      setConversation(historique)
    }

    chargerConversationBrain()

    return () => {
      actif = false
    }
  }, [user?.id])


  const [brainLoading, setBrainLoading] =
    useState(false)

  const [envoiLoading, setEnvoiLoading] =
    useState(false)

  const [erreur, setErreur] =
    useState('')

  const [merciType, setMerciType] =
    useState(null)


  const [support, setSupport] =
    useState({
      sujet: '',
      message: '',
    })


  const [idee, setIdee] =
    useState({
      titre: '',
      description: '',
    })


  const [bug, setBug] =
    useState({
      ecran: pageActuelle,
      description: '',
      attendu: '',
    })


  const prenom = useMemo(
    () =>
      user?.user_metadata?.prenom ||
      user?.email?.split('@')?.[0] ||
      'toi',
    [user]
  )


  function fermer() {
    setOuverte(false)
    setVue('menu')
    setErreur('')
  }


  function retour() {
    setVue('menu')
    setErreur('')
  }


  /* ==========================================================
     BRAIN
     ========================================================== */

  async function envoyerQuestion(event) {
    event.preventDefault()

    const texte =
      message.trim()

    if (
      !texte ||
      brainLoading
    ) {
      return
    }

    setErreur('')
    setMessage('')

    const historique =
      [...conversation]

    setConversation(
      (prev) => [
        ...prev,
        {
          role: 'user',
          texte,
        },
      ]
    )

    setBrainLoading(true)

    try {

      if (user?.id) {
        const { error: sauvegardeUserError } =
          await supabase
            .from('brain_messages')
            .insert({
              utilisateur_id: user.id,
              role: 'user',
              texte,
            })

        if (sauvegardeUserError) {
          console.error(
            '[HB+] Sauvegarde message utilisateur Brain :',
            sauvegardeUserError
          )
        }
      }

      const decisionAssistant =
        await demanderAssistantBrain({
          question: texte,

          historique,

          contexte: {
            page:
              pageActuelle,

            date:
              new Date()
                .toISOString()
                .slice(0, 10),

            produit:
              'HB+',
          },
        })

      const reponse =
        decisionAssistant?.reponse || ''

      setConversation(
        (prev) => [
          ...prev,

          {
            role: 'brain',

            texte:
              reponse ||
              "Je n’arrive pas à joindre Brain pour le moment. Ta question n’est pas perdue, tu peux réessayer dans quelques instants.",
          },
        ]
      )

      if (user?.id && reponse) {
        const { error: sauvegardeBrainError } =
          await supabase
            .from('brain_messages')
            .insert({
              utilisateur_id: user.id,
              role: 'brain',
              texte: reponse,
            })

        if (sauvegardeBrainError) {
          console.error(
            '[HB+] Sauvegarde réponse Brain :',
            sauvegardeBrainError
          )
        }
      }

    } catch (error) {

      console.error(
        '[HB+] Erreur assistant :',
        error
      )

      setConversation(
        (prev) => [
          ...prev,

          {
            role: 'brain',
            texte:
              "Je rencontre un problème de connexion. Réessaie dans quelques instants.",
          },
        ]
      )

    } finally {

      setBrainLoading(false)

    }
  }


  /* ==========================================================
     SUPPORT / IDEE / BUG
     ========================================================== */
  async function envoyerAssistance(type, payload) {

    const labels = {
      support: 'SAV',
      idee: 'Idée',
      bug: 'Bug',
    }

    const label =
      labels[type] || 'Assistance'

    const parties = [
      `Sujet : ${payload.sujet || ''}`,
      '',
      payload.message || '',
    ]

    if (
      type === 'bug' &&
      payload.metadata?.attendu
    ) {
      parties.push(
        '',
        'Comportement attendu :',
        payload.metadata.attendu
      )
    }

    if (
      type === 'bug' &&
      payload.metadata?.url
    ) {
      parties.push(
        '',
        'URL :',
        payload.metadata.url
      )
    }

    if (
      type === 'bug' &&
      payload.metadata?.user_agent
    ) {
      parties.push(
        '',
        'Navigateur / appareil :',
        payload.metadata.user_agent
      )
    }

    const {
      data,
      error,
    } =
      await supabase.functions.invoke(
        'send-feedback',
        {
          body: {
            type: label,

            message:
              parties.join('\n'),

            page:
              payload.page ||
              pageActuelle ||
              'HB+',

            utilisateur_email:
              payload.email ||
              user?.email ||
              'Non renseigné',
          },
        }
      )

    if (error) {
      throw error
    }

    if (data?.success === false) {
      throw new Error(
        data?.error ||
        "L'email d'assistance n'a pas pu être envoyé."
      )
    }

    return data
  }


  async function soumettreFormulaire(type) {

    if (
      !user?.id ||
      envoiLoading
    ) {
      return
    }

    setErreur('')


    let payload = null


    if (type === 'support') {

      if (
        !support.sujet.trim() ||
        !support.message.trim()
      ) {
        setErreur(
          'Ajoute un sujet et ton message.'
        )
        return
      }

      payload = {
        utilisateur_id:
          user.id,

        email:
          user.email || null,

        type:
          'support',

        page:
          pageActuelle,

        sujet:
          support.sujet.trim(),

        message:
          support.message.trim(),

        metadata: {},
      }

    }


    if (type === 'idee') {

      if (
        !idee.titre.trim() ||
        !idee.description.trim()
      ) {
        setErreur(
          'Ajoute ton idée et explique pourquoi elle serait utile.'
        )
        return
      }

      payload = {
        utilisateur_id:
          user.id,

        email:
          user.email || null,

        type:
          'idee',

        page:
          pageActuelle,

        sujet:
          idee.titre.trim(),

        message:
          idee.description.trim(),

        metadata: {},
      }

    }


    if (type === 'bug') {

      if (
        !bug.description.trim()
      ) {
        setErreur(
          'Explique ce qui ne fonctionne pas.'
        )
        return
      }

      payload = {
        utilisateur_id:
          user.id,

        email:
          user.email || null,

        type:
          'bug',

        page:
          bug.ecran.trim() ||
          pageActuelle,

        sujet:
          `Bug · ${
            bug.ecran.trim() ||
            pageActuelle
          }`,

        message:
          bug.description.trim(),

        metadata: {
          attendu:
            bug.attendu.trim(),

          url:
            window.location.href,

          user_agent:
            navigator.userAgent,
        },
      }

    }


    if (!payload) return


    setEnvoiLoading(true)

    try {

      const {
        error,
      } =
        await supabase
          .from(
            'assistance_messages'
          )
          .insert(payload)


      if (error) {
        throw error
      }


      /*
       * La demande est enregistrée dans Supabase,
       * puis envoyée directement au SAV HB+.
       */
      await envoyerAssistance(type, payload)


      setMerciType(type)

      setSupport({
        sujet: '',
        message: '',
      })

      setIdee({
        titre: '',
        description: '',
      })

      setBug({
        ecran:
          pageActuelle,
        description: '',
        attendu: '',
      })

      setVue('merci')

    } catch (error) {

      console.error(
        '[HB+] Envoi assistance impossible :',
        error
      )

      setErreur(
        "L’envoi n’a pas fonctionné. Réessaie dans quelques instants."
      )

    } finally {

      setEnvoiLoading(false)

    }
  }


  const merci = {
    support: {
      titre:
        'Ton message est envoyé.',
      texte:
        'L’équipe HB+ a bien reçu ta demande.',
    },

    idee: {
      titre:
        'Ton idée est enregistrée.',
      texte:
        'Merci. Elle rejoint directement les retours produit HB+.',
    },

    bug: {
      titre:
        'Le bug est signalé.',
      texte:
        'Les informations nécessaires ont bien été enregistrées.',
    },
  }[merciType] || {
    titre:
      'C’est enregistré.',
    texte:
      'Merci.',
  }


  return (
    <>

      <button
        type="button"
        className="hb-help-trigger"
        onClick={() =>
          setOuverte(true)
        }
        aria-expanded={ouverte}
      >
        <span className="hb-help-trigger-dot" />
        Besoin d’aide ?
      </button>


      {ouverte && (

        <div
          className="hb-help-backdrop"

          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              fermer()
            }
          }}
        >

          <section
            className="hb-help-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Assistance HB+"
          >

            <div className="hb-help-panel-top">

              {vue !== 'menu' ? (

                <button
                  type="button"
                  className="hb-help-back"
                  onClick={retour}
                >
                  ←
                </button>

              ) : (

                <span className="hb-help-orb" />

              )}


              <div>

                <small>
                  Assistance HB+
                </small>

                <strong>

                  {vue === 'menu'
                    ? `Comment puis-je t’aider, ${prenom} ?`

                    : vue === 'brain'
                    ? 'Parler avec Brain'

                    : vue === 'support'
                    ? 'Contacter l’équipe'

                    : vue === 'idee'
                    ? 'Soumettre une idée'

                    : vue === 'bug'
                    ? 'Signaler un bug'

                    : 'Merci'}

                </strong>

              </div>


              <button
                type="button"
                className="hb-help-close"
                onClick={fermer}
                aria-label="Fermer"
              >
                ×
              </button>

            </div>


            {vue === 'menu' && (

              <div className="hb-help-menu">

                {CHOIX.map(
                  (item) => (

                    <button
                      key={item.id}
                      type="button"
                      className="hb-help-choice"
                      onClick={() => {
                        setErreur('')
                        setVue(item.id)
                      }}
                    >

                      <span
                        className={
                          `hb-help-choice-icon is-${item.id}`
                        }
                      >
                        {item.badge}
                      </span>


                      <span className="hb-help-choice-copy">

                        <strong>
                          {item.titre}
                        </strong>

                        <small>
                          {item.sousTitre}
                        </small>

                      </span>


                      <span className="hb-help-choice-arrow">
                        →
                      </span>

                    </button>

                  )
                )}

              </div>

            )}


            {vue === 'brain' && (

              <div className="hb-help-brain">

                <div className="hb-help-chat">

                  {conversation.length === 0 && (

                    <div className="hb-help-message is-brain">
                      Pose-moi ta question. Je te réponds directement ici.
                    </div>

                  )}


                  {conversation.map(
                    (item, index) => (

                      <div
                        key={`${item.role}-${index}`}
                        className={
                          `hb-help-message is-${item.role}`
                        }
                      >
                        {item.texte}
                      </div>

                    )
                  )}


                  {brainLoading && (

                    <div className="hb-help-message is-brain hb-help-thinking">
                      Brain réfléchit…
                    </div>

                  )}

                </div>


                <form
                  className="hb-help-chat-form"
                  onSubmit={
                    envoyerQuestion
                  }
                >

                  <textarea
                    value={message}

                    onChange={(event) =>
                      setMessage(
                        event.target.value
                      )
                    }

                    placeholder="Pose ta question…"

                    rows={3}

                    disabled={
                      brainLoading
                    }
                  />


                  <button
                    type="submit"
                    disabled={
                      brainLoading ||
                      !message.trim()
                    }
                  >
                    {brainLoading
                      ? '…'
                      : 'Envoyer'}
                  </button>

                </form>

              </div>

            )}


            {vue === 'support' && (

              <div className="hb-help-form">

                <Champ label="Sujet">

                  <input
                    value={
                      support.sujet
                    }

                    onChange={(event) =>
                      setSupport(
                        (prev) => ({
                          ...prev,
                          sujet:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Ex. Je n’arrive plus à accéder à…"
                  />

                </Champ>


                <Champ label="Explique-moi ce qu’il se passe">

                  <textarea
                    value={
                      support.message
                    }

                    onChange={(event) =>
                      setSupport(
                        (prev) => ({
                          ...prev,
                          message:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Décris ton besoin…"

                    rows={5}
                  />

                </Champ>


                {erreur && (
                  <p className="hb-help-error">
                    {erreur}
                  </p>
                )}


                <button
                  type="button"
                  className="hb-help-submit"

                  disabled={
                    envoiLoading
                  }

                  onClick={() =>
                    soumettreFormulaire(
                      'support'
                    )
                  }
                >
                  {envoiLoading
                    ? 'Envoi…'
                    : 'Envoyer à l’équipe'}
                </button>

              </div>

            )}


            {vue === 'idee' && (

              <div className="hb-help-form">

                <Champ label="Ton idée">

                  <input
                    value={
                      idee.titre
                    }

                    onChange={(event) =>
                      setIdee(
                        (prev) => ({
                          ...prev,
                          titre:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Ex. Ajouter une vue semaine…"
                  />

                </Champ>


                <Champ label="Pourquoi ce serait utile ?">

                  <textarea
                    value={
                      idee.description
                    }

                    onChange={(event) =>
                      setIdee(
                        (prev) => ({
                          ...prev,
                          description:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Explique ton besoin et ce que ça changerait…"

                    rows={5}
                  />

                </Champ>


                {erreur && (
                  <p className="hb-help-error">
                    {erreur}
                  </p>
                )}


                <button
                  type="button"
                  className="hb-help-submit"

                  disabled={
                    envoiLoading
                  }

                  onClick={() =>
                    soumettreFormulaire(
                      'idee'
                    )
                  }
                >
                  {envoiLoading
                    ? 'Enregistrement…'
                    : 'Soumettre l’idée'}
                </button>

              </div>

            )}


            {vue === 'bug' && (

              <div className="hb-help-form">

                <Champ label="Écran concerné">

                  <input
                    value={
                      bug.ecran
                    }

                    onChange={(event) =>
                      setBug(
                        (prev) => ({
                          ...prev,
                          ecran:
                            event.target.value,
                        })
                      )
                    }
                  />

                </Champ>


                <Champ label="Que se passe-t-il ?">

                  <textarea
                    value={
                      bug.description
                    }

                    onChange={(event) =>
                      setBug(
                        (prev) => ({
                          ...prev,
                          description:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Décris le bug…"

                    rows={4}
                  />

                </Champ>


                <Champ label="Qu’aurait-il dû se passer ?">

                  <textarea
                    value={
                      bug.attendu
                    }

                    onChange={(event) =>
                      setBug(
                        (prev) => ({
                          ...prev,
                          attendu:
                            event.target.value,
                        })
                      )
                    }

                    placeholder="Décris le comportement attendu…"

                    rows={3}
                  />

                </Champ>


                {erreur && (
                  <p className="hb-help-error">
                    {erreur}
                  </p>
                )}


                <button
                  type="button"
                  className="hb-help-submit"

                  disabled={
                    envoiLoading
                  }

                  onClick={() =>
                    soumettreFormulaire(
                      'bug'
                    )
                  }
                >
                  {envoiLoading
                    ? 'Enregistrement…'
                    : 'Signaler le bug'}
                </button>

              </div>

            )}


            {vue === 'merci' && (

              <div className="hb-help-thanks">

                <span>✓</span>

                <strong>
                  {merci.titre}
                </strong>

                <p>
                  {merci.texte}
                </p>

                <button
                  type="button"
                  onClick={fermer}
                >
                  Fermer
                </button>

              </div>

            )}

          </section>

        </div>

      )}

    </>
  )
}
