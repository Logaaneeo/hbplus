export default function BrainTag({ color = '#aa3bff', size = 12 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0, display: 'inline-block' }}
    >
      {/* Corps nuageux du cerveau */}
      <path
        d="M9 22 C6 22 4 20 4 17.5 C4 16 4.8 14.7 6 14 C5.5 13.3 5.2 12.5 5.2 11.5 C5.2 9.2 7 7.5 9.2 7.5 C9.5 7.5 9.8 7.6 10.1 7.7 C10.8 6 12.3 5 14 5 C15.7 5 17 5.8 17.8 7 C18.3 6.4 19.1 6 20 6 C21.8 6 23.2 7.4 23.2 9.2 C23.2 9.5 23.1 9.8 23 10.1 C24.2 10.7 25 12 25 13.5 C25 14.2 24.8 14.9 24.4 15.4 C25.4 16.1 26 17.2 26 18.5 C26 20.8 24.1 22.5 21.8 22.5 L10 22.5 Z"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={color + '18'}
      />
      {/* Ligne centrale */}
      <path
        d="M16 8 C16 8 15 11 16 14 C17 17 16 22 16 22"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Sillons gauche */}
      <path
        d="M10 11 C11 12 11 13 10 14"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M10 16 C11 17 11 18 10 19"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Sillons droite */}
      <path
        d="M22 12 C21 13 21 14 22 15"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M22 17 C21 18 21 19 22 20"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Petites jambes */}
      <path
        d="M12 22.5 L11 27"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M20 22.5 L21 27"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}