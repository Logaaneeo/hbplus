import BrainSketch from '../sketches/Brain.jsx'

export default function BrainLoader({
title = 'HB+ clarifie tes pensées…',
description = 'Tri, priorités et clarté en cours.',
}) {
return (
<div className="hb-brain-loader" role="status" aria-live="polite">
<div className="hb-brain-loader-card">
<BrainSketch className="hb-brain-loader-sketch" />

<h2>{title}</h2>
<p>{description}</p>

<div className="hb-brain-loader-dots" aria-hidden="true">
<span />
<span />
<span />
</div>
</div>
</div>
)
}