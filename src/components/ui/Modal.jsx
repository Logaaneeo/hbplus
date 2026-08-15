import Button from './Button.jsx'

export default function Modal({
open,
title,
description,
children,
confirmLabel,
cancelLabel = 'Annuler',
onConfirm,
onClose,
}) {
if (!open) return null

return (
<div className="hb-modal-backdrop" onMouseDown={onClose}>
<section
className="hb-modal"
role="dialog"
aria-modal="true"
aria-labelledby="hb-modal-title"
onMouseDown={(event) => event.stopPropagation()}
>
<header className="hb-modal-header">
<div>
{title && <h2 id="hb-modal-title">{title}</h2>}
{description && <p>{description}</p>}
</div>

<button className="hb-modal-close" onClick={onClose} aria-label="Fermer">
×
</button>
</header>

{children && <div className="hb-modal-body">{children}</div>}

{(confirmLabel || cancelLabel) && (
<footer className="hb-modal-footer">
{cancelLabel && (
<Button variant="secondary" onClick={onClose}>
{cancelLabel}
</Button>
)}

{confirmLabel && (
<Button variant="primary" onClick={onConfirm}>
{confirmLabel}
</Button>
)}
</footer>
)}
</section>
</div>
)
}