import Button from './Button.jsx'

export default function EmptyState({
sketch,
title,
description,
actionLabel,
onAction,
}) {
return (
<div className="hb-empty-state">
{sketch && <div className="hb-empty-state-sketch">{sketch}</div>}

<h3>{title}</h3>

{description && <p>{description}</p>}

{actionLabel && (
<Button variant="secondary" onClick={onAction}>
{actionLabel}
</Button>
)}
</div>
)
}