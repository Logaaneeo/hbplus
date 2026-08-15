export default function Progress({
value = 0,
label,
className = '',
}) {
const safeValue = Math.min(100, Math.max(0, Number(value) || 0))

return (
<div className={`hb-progress ${className}`.trim()}>
{(label || label === '') && (
<div className="hb-progress-head">
<span>{label}</span>
<strong>{safeValue}%</strong>
</div>
)}

<div className="hb-progress-track">
<span style={{ width: `${safeValue}%` }} />
</div>
</div>
)
}