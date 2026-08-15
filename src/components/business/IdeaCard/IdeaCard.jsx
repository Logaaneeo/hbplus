import { Card, Badge } from '../../ui'

export default function IdeaCard({
title,
description,
score,
category,
onClick,
}) {
return (
<Card className="hb-idea-card" onClick={onClick}>
<div className="hb-idea-card-head">
<Badge variant="primary">{category}</Badge>
<Badge>{score}/100</Badge>
</div>

<h3>{title}</h3>

<p>{description}</p>
</Card>
)
}
