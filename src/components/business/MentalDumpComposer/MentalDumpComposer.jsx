import { useMemo, useState } from 'react'
import { Button } from '../../ui'

export default function MentalDumpComposer({
 placeholder = `Écris tout ce qui te passe par la tête…\nUne idée par ligne.\nAucun tri maintenant.`,
 submitLabel = 'Analyser mes pensées',
 onSubmit,
}) {
 const [text, setText] = useState('')

 const thoughts = useMemo(() => {
 return text
 .split('\n')
 .map((line) => line.trim())
 .filter(Boolean)
 }, [text])

 function handleSubmit() {
 if (thoughts.length === 0) return

 onSubmit?.({
 rawText: text,
 thoughts,
 count: thoughts.length,
 })
 }

 return (
 <section className="hb-mental-dump-composer">
 <textarea
 className="hb-mental-dump-input"
 value={text}
 onChange={(event) => setText(event.target.value)}
 placeholder={placeholder}
 />

 <footer className="hb-mental-dump-footer">
 <span>
 {thoughts.length > 0
 ? `${thoughts.length} pensée${thoughts.length > 1 ? 's' : ''} posée${thoughts.length > 1 ? 's' : ''}`
 : 'Pose tout. HB+ clarifiera ensuite.'}
 </span>

 <Button variant="primary" onClick={handleSubmit} disabled={thoughts.length === 0}>
 {submitLabel}
 </Button>
 </footer>
 </section>
 )
}