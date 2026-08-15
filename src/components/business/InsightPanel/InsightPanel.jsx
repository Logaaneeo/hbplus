import { Card, Badge } from '../../ui'

export default function InsightPanel({
title = "Ce que HB+ remarque",
insights = [],
}) {
return (
<Card className="hb-insight-panel">
<header className="hb-insight-header">
<div>
<p className="hb-kicker">Analyse</p>
<h2>{title}</h2>
</div>

<Badge variant="primary">
{insights.length}
</Badge>
</header>

<div className="hb-insight-list">
{insights.length === 0 ? (
<p className="hb-insight-empty">
Les informations apparaîtront ici après ta décharge mentale.
</p>
) : (
insights.map((item, index) => (
<article
key={index}
className="hb-insight-item"
>
<span>{index + 1}</span>

<div>
<strong>{item.title}</strong>
<p>{item.description}</p>
</div>
</article>
))
)}
</div>
</Card>
)
}