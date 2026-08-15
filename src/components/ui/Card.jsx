export default function Card({
children,
className = '',
variant = 'default',
...props
}) {
return (
<section className={`hb-card hb-card-${variant} ${className}`} {...props}>
{children}
</section>
)
}