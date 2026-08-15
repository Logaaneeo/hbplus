import { Card, Badge, Progress } from '../../ui'

export default function ProjectCard({
title,
progress = 0,
tasks = 0,
completed = 0,
priority = 'Normal',
onClick,
}) {
return (
<Card className="hb-project-card" onClick={onClick}>
<div className="hb-project-card-head">
<h3>{title}</h3>

<Badge
variant={
priority === 'Haute'
? 'danger'
: priority === 'Moyenne'
? 'warning'
: 'neutral'
}
>
{priority}
</Badge>
</div>

<Progress
value={progress}
label={`${completed}/${tasks} tâches`}
/>
</Card>
)
}