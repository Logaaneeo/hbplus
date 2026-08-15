export default function Button({
children,
variant = 'primary',
size = 'default',
type = 'button',
className = '',
...props
}) {
return (
<button
type={type}
className={`hb-button hb-button-${variant} hb-button-${size} ${className}`}
{...props}
>
{children}
</button>
)
}