export default function SettingsSketch({ className = '' }) {
return (
<svg className={`hb-sketch-icon ${className}`} viewBox="0 0 64 64" fill="none">
<circle cx="32" cy="32" r="7" />
<path d="M32 10v8" />
<path d="M32 46v8" />
<path d="M10 32h8" />
<path d="M46 32h8" />
<path d="M16 16l6 6" />
<path d="M42 42l6 6" />
<path d="M48 16l-6 6" />
<path d="M22 42l-6 6" />
</svg>
)
}