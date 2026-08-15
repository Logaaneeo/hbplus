export default function Textarea({
label,
id,
className = '',
...props
}) {
return (
<label className={`hb-field ${className}`} htmlFor={id}>
{label && <span>{label}</span>}
<textarea id={id} className="hb-textarea" {...props} />
</label>
)
}