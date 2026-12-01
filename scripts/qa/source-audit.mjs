import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const src = path.join(root, 'src')
const findings = []
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(p)
    else if (/\.(js|jsx)$/.test(ent.name)) scan(p)
  }
}
function scan(file) {
  const text = fs.readFileSync(file, 'utf8')
  const rel = path.relative(root, file)
  const rules = [
    ['HIGH', /dangerouslySetInnerHTML/g, 'HTML injecté directement : vérifier la sanitation'],
    ['MEDIUM', /window\.location\s*=/g, 'Navigation dure détectée'],
    ['MEDIUM', /console\.error\(/g, 'Chemin d’erreur runtime à couvrir'],
    ['LOW', /TODO|FIXME/g, 'Dette explicite TODO/FIXME'],
  ]
  for (const [severity, re, message] of rules) {
    const matches = [...text.matchAll(re)]
    for (const m of matches) {
      const line = text.slice(0, m.index).split('\n').length
      findings.push({ severity, file: rel, line, message })
    }
  }
}
walk(src)
fs.mkdirSync('qa-report', { recursive: true })
fs.writeFileSync('qa-report/source-audit.json', JSON.stringify(findings, null, 2))
const counts = Object.groupBy ? Object.groupBy(findings, x => x.severity) : findings.reduce((a,x)=>((a[x.severity]??=[]).push(x),a),{})
console.log('HB+ SOURCE AUDIT')
for (const sev of ['HIGH','MEDIUM','LOW']) console.log(`${sev}: ${(counts[sev]||[]).length}`)
console.log(`Rapport: qa-report/source-audit.json`)
