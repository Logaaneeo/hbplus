import fs from 'node:fs'
const p = './package.json'
if (!fs.existsSync(p)) throw new Error('Lance ce script depuis la racine de HB+ (package.json introuvable).')
const d = JSON.parse(fs.readFileSync(p, 'utf8'))
d.scripts ||= {}
Object.assign(d.scripts, {
  'qa:source': 'node scripts/qa/source-audit.mjs',
  'qa:e2e': 'playwright test',
  'qa:report': 'playwright show-report qa-report/html',
  'test:hbplus': 'node scripts/qa/run-all.mjs'
})
d.devDependencies ||= {}
d.devDependencies['@playwright/test'] ||= '^1.55.0'
fs.writeFileSync(p, JSON.stringify(d, null, 2) + '\n')
console.log('Scripts QA ajoutés à package.json.')
