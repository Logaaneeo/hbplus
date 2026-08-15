export default function Input({
label,
id,
className = '',
...props
}) {
return (
<label className={`hb-field ${className}`} htmlFor={id}>
{label && <span>{label}</span>}
<input id={id} className="hb-input" {...props} />
</label>
)
}