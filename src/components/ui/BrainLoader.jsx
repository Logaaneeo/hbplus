import BrainSketch from '../sketches/Brain.jsx'

export default function BrainLoader({
  title = 'Brain analyse…',
  description = 'Quelques secondes.',
}) {
  return (
    <div className="hb-brain-loader hb-brain-loader-compact" role="status" aria-live="polite">
      <div className="hb-brain-loader-card">
        <BrainSketch className="hb-brain-loader-sketch" />

        <div className="hb-brain-loader-copy">
          <h2>{title}</h2>
          <p>{description}</p>

          <div className="hb-brain-loader-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </div>
  )
}
