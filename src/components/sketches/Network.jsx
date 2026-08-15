export default function NetworkSketch({ className = '' }) {
return (
<svg className={`hb-sketch-icon ${className}`} viewBox="0 0 64 64" fill="none">
<circle cx="18" cy="22" r="6" />
<circle cx="46" cy="18" r="6" />
<circle cx="34" cy="46" r="6" />
<path d="M24 21l16-2" />
<path d="M21 27l10 14" />
<path d="M43 24l-7 16" />
</svg>
)
}