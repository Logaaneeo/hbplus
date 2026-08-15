export default function PageHeader({
kicker,
title,
description,
action,
children,
}) {
return (
<header className="hb-page-header">
<div>
{kicker && <p className="hb-kicker">{kicker}</p>}
<h1>{title}</h1>
{description && <p className="hb-page-description">{description}</p>}
</div>

{action && <div className="hb-page-action">{action}</div>}

{children}
</header>
)
}