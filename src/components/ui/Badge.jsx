export default function Badge({
children,
variant = 'neutral',
size = 'md',
className = '',
}) {
return (
<span
className={`hb-badge hb-badge-${variant} hb-badge-size-${size} ${className}`}
>
{children}
</span>
)
}