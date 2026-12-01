function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3a4 4 0 0 1 4 4v4a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4Z" />
        <path d="M6 11a6 6 0 0 0 12 0" />
        <path d="M12 17v4M9 21h6" />
      </g>
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m6.5 12.5 3.4 3.4 7.6-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MobileProgress({ etape }) {
  return (
    <div className="hbm-dc-progress" aria-label={`Étape ${etape} sur 4`}>
      {[1, 2, 3, 4].map((item) => (
        <span
          key={item}
          className={item <= etape ? 'is-active' : ''}
        />
      ))}
    </div>
  )
}

function MobileHeader({ kicker, title, description, etape }) {
  return (
    <>
      <header className="hbm-dc-header">
        <span className="hbm-dc-kicker">{kicker}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </header>

      <MobileProgress etape={etape} />
    </>
  )
}

function TypeSwitch({ idea, onChange }) {
  return (
    <div className="hbm-dc-type-switch">
      <button
        type="button"
        className={idea.type === 'Tâche' ? 'is-active' : ''}
        onClick={() => onChange(idea.id, 'Tâche')}
      >
        Tâche
      </button>

      <button
        type="button"
        className={idea.type === 'Idée' ? 'is-active' : ''}
        onClick={() => onChange(idea.id, 'Idée')}
      >
        Idée
      </button>
    </div>
  )
}

export default function MobileDechargeView({
  prenom,
  etape,
  texte,
  texteInterim,
  nbPensees,
  updateText,
  microSupporte,
  microActif,
  toggleMicro,
  erreurMicro,
  analyserEtape1,
  saving,
  idees,
  changerType,
  changerSphere,
  scorerEtape2,
  selectedIds,
  toggleSelection,
  revenirTop3HB,
  top3,
  validerTop3,
  terminerDecharge,
}) {
  const selectionCount = selectedIds.length

  if (etape === 1) {
    return (
      <section className="hbm-dc">
        <MobileHeader
          kicker="Décharge"
          title="Qu’est-ce qui tourne dans ta tête ?"
          description="Pose tout ici. Pas besoin de trier."
          etape={1}
        />

        <div className="hbm-dc-compose">
          <textarea
            value={texte}
            onChange={(event) => updateText(event.target.value)}
            placeholder={
              'Appeler mon client avant vendredi\nFinir le post Instagram\nPenser au rendez-vous…'
            }
            autoCapitalize="sentences"
            enterKeyHint="enter"
          />

          {texteInterim && (
            <div className="hbm-dc-interim">
              {texteInterim}…
            </div>
          )}

          <div className="hbm-dc-compose-bottom">
            <span>
              {nbPensees > 0
                ? `${nbPensees} pensée${nbPensees > 1 ? 's' : ''}`
                : 'Écris ou dicte'}
            </span>

            {microSupporte && (
              <button
                type="button"
                className={`hbm-dc-mic ${microActif ? 'is-active' : ''}`}
                onClick={toggleMicro}
                aria-label={microActif ? 'Arrêter la dictée' : 'Dicter'}
              >
                <MicIcon />
              </button>
            )}
          </div>
        </div>

        {erreurMicro && (
          <p className="hbm-dc-error" role="alert">
            {erreurMicro}
          </p>
        )}

        <button
          type="button"
          className="hbm-dc-primary"
          disabled={!texte.trim() || saving}
          onClick={analyserEtape1}
        >
          {saving ? 'Brain analyse…' : 'Analyser ma décharge'}
        </button>
      </section>
    )
  }

  if (etape === 2) {
    return (
      <section className="hbm-dc">
        <MobileHeader
          kicker="Séparer"
          title="HB+ a remis de l’ordre."
          description="Vérifie rapidement. Tu gardes le dernier mot."
          etape={2}
        />

        <div className="hbm-dc-thoughts">
          {idees.map((idea) => (
            <article key={idea.id} className="hbm-dc-thought">
              <p>{idea.texte}</p>

              <div className="hbm-dc-thought-tools">
                <TypeSwitch idea={idea} onChange={changerType} />

                <button
                  type="button"
                  className="hbm-dc-sphere"
                  onClick={() => changerSphere(idea.id)}
                >
                  {idea.sphere === 'perso' ? 'Perso' : 'Pro'}
                </button>
              </div>
            </article>
          ))}
        </div>

        <button
          type="button"
          className="hbm-dc-primary"
          disabled={!idees.length || saving}
          onClick={scorerEtape2}
        >
          Choisir mes priorités
        </button>
      </section>
    )
  }

  if (etape === 3) {
    return (
      <section className="hbm-dc">
        <MobileHeader
          kicker="Prioriser"
          title="Voilà ton cap."
          description="HB+ te propose jusqu’à 3 priorités."
          etape={3}
        />

        <div className="hbm-dc-selection-status">
          <span>TOP 3</span>
          <strong>{selectionCount}/3</strong>
        </div>

        <div className="hbm-dc-priority-list">
          {idees
            .filter((idea) => idea.type === 'Tâche' || idea.type === 'Idée')
            .map((idea) => {
              const selected = selectedIds.includes(idea.id)
              const rank = selected ? selectedIds.indexOf(idea.id) + 1 : null

              return (
                <button
                  type="button"
                  key={idea.id}
                  className={`hbm-dc-priority ${selected ? 'is-selected' : ''}`}
                  onClick={() => toggleSelection(idea.id)}
                >
                  <span className="hbm-dc-priority-check">
                    {selected ? rank : <span />}
                  </span>

                  <span className="hbm-dc-priority-copy">
                    <strong>{idea.texte}</strong>
                    <small>
                      {idea.type}
                      {idea.score != null ? ` · ${idea.score}/10` : ''}
                    </small>
                  </span>

                  {selected && (
                    <span className="hbm-dc-check-icon">
                      <CheckIcon />
                    </span>
                  )}
                </button>
              )
            })}
        </div>

        {top3.length > 0 && (
          <button
            type="button"
            className="hbm-dc-text-action"
            onClick={revenirTop3HB}
          >
            Reprendre la proposition de HB+
          </button>
        )}

        <button
          type="button"
          className="hbm-dc-primary"
          disabled={selectionCount === 0 || saving}
          onClick={validerTop3}
        >
          {saving ? 'Enregistrement…' : 'Valider mon TOP 3'}
        </button>
      </section>
    )
  }

  return (
    <section className="hbm-dc hbm-dc-finish">
      <MobileHeader
        kicker="C’est rangé"
        title={`${prenom}, tu peux relâcher.`}
        description="Ta décharge est enregistrée et ton cap est à jour."
        etape={4}
      />

      <div className="hbm-dc-done">
        <div className="hbm-dc-done-icon">
          <CheckIcon />
        </div>

        <strong>Tout est à sa place.</strong>
        <p>Tu n’as plus besoin de le garder dans ta tête.</p>
      </div>

      <button
        type="button"
        className="hbm-dc-primary"
        onClick={terminerDecharge}
      >
        Voir mon TOP 3
      </button>
    </section>
  )
}
