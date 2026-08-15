import cerveauUrl from '../../assets/cerveau-mascotte.svg'
import './CerveauMascotte.css'

// Mascotte HB+ (cerveau-nuage). Utilise le vrai vectoriel, animé "respiration".
//   <CerveauMascotte size={180} />           -> respire
//   <CerveauMascotte size={64} anime={false}/> -> figé (pour une icône)
export default function CerveauMascotte({ size = 160, anime = true, className = '' }) {
  return (
    <img
      src={cerveauUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`hb-mascotte ${anime ? 'is-anime' : ''} ${className}`.trim()}
      style={{ width: size, height: size }}
    />
  )
}