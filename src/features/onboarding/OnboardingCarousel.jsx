import { useState } from 'react'
import BrainSketch from '../../components/sketches/Brain.jsx'
import BulbSketch from '../../components/sketches/Bulb.jsx'
import FolderSketch from '../../components/sketches/Folder.jsx'
import GridSketch from '../../components/sketches/Grid.jsx'

// ── Onboarding HB+ ──
// Joué une seule fois, à la première inscription. Présente le cœur du produit
// (décharge → TOP 3 → idées & projets) sans Planning ni Réseau, puis dépose
// l'utilisateur directement sur sa première décharge.
export default function OnboardingCarousel({ user, onTerminer }) {
  const prenom = user?.user_metadata?.prenom || user?.email?.split('@')[0] || ''

  const ecrans = [
    {
      Icone: BrainSketch,
      kicker: 'Bienvenue',
      titre: <>Bienvenue dans HB+,<br />{prenom || 'toi'}.</>,
      texte:
        'Ton esprit n’est pas fait pour tout retenir. Il est fait pour créer, décider, avancer. HB+ s’occupe de garder le reste.',
    },
    {
      Icone: BrainSketch,
      kicker: 'La décharge mentale',
      titre: <>Vide ton cerveau,<br />sans filtre.</>,
      texte:
        'Dépose tout ce qui t’encombre l’esprit · idées, tâches, préoccupations. HB+ t’aide à faire le tri après. Pour l’instant, laisse sortir.',
    },
    {
      Icone: GridSketch,
      kicker: 'Le TOP 3',
      titre: <>Ce qui compte<br />émerge tout seul.</>,
      texte:
        'À partir de ta décharge, HB+ fait remonter les trois choses qui méritent vraiment ton attention aujourd’hui. Le reste peut attendre.',
    },
    {
      Icone: BulbSketch,
      kicker: 'Idées & projets',
      titre: <>Rien ne se perd,<br />jamais.</>,
      texte:
        'Chaque idée déposée reste en sécurité dans ta banque. Quand elle est mûre, elle devient un projet que tu pilotes à ton rythme.',
    },
    {
      Icone: FolderSketch,
      kicker: 'C’est parti',
      titre: <>Prête à alléger<br />ton esprit ?</>,
      texte:
        'Ta première décharge t’attend. Deux minutes pour tout déposer, et sentir la différence.',
    },
  ]

  const [index, setIndex] = useState(0)
  const dernier = index === ecrans.length - 1
  const ecran = ecrans[index]
  const Icone = ecran.Icone

  function suivant() {
    if (dernier) onTerminer()
    else setIndex((i) => i + 1)
  }

  return (
    <div className="hb-onb" role="dialog" aria-modal="true" aria-label="Découverte de HB+">
      <button type="button" className="hb-onb-skip" onClick={onTerminer}>
        Passer l’introduction
      </button>

      <div className="hb-onb-stage" key={index}>
        <span className="hb-onb-icon">
          <Icone />
        </span>

        <p className="hb-onb-kicker">
          {ecran.kicker} · {index + 1} sur {ecrans.length}
        </p>

        <h1 className="hb-onb-titre hb-type-t1">{ecran.titre}</h1>

        <p className="hb-onb-texte">{ecran.texte}</p>
      </div>

      <div className="hb-onb-foot">
        <div className="hb-onb-dots" aria-hidden="true">
          {ecrans.map((_, i) => (
            <span key={i} className={`hb-onb-dot ${i === index ? 'is-active' : ''}`} />
          ))}
        </div>

        <button type="button" className="hb-onb-cta" onClick={suivant}>
          {dernier ? 'Faire ma première décharge →' : 'Continuer →'}
        </button>

        {index > 0 && (
          <button type="button" className="hb-onb-back" onClick={() => setIndex((i) => i - 1)}>
            Retour
          </button>
        )}
      </div>
    </div>
  )
}