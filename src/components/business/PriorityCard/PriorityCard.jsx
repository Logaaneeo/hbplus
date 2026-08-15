import { Card, Badge } from '../../ui'

export default function PriorityCard({
title,
description,
level = 'Haute',
score = 100,
onClick,
}) {
const variant =
level === 'Haute'
? 'danger'
: level === 'Moyenne'
? 'warning'
: 'success'

return (
<Card className="hb-priority-card" onClick={onClick}>
<div className="hb-priority-head">
<Badge variant={variant}>{level}</Badge>
<strong>{score}</strong>
</div>

<h3>{title}</h3>

<p>{description}</p>
</Card>
)
}