import { spawnSync } from 'node:child_process'
const cmds = [
  ['npm', ['run', 'build']],
  ['node', ['scripts/qa/source-audit.mjs']],
  ['npx', ['playwright', 'test']],
]
let failed = false
for (const [cmd,args] of cmds) {
  console.log(`\n=== ${cmd} ${args.join(' ')} ===`)
  const r = spawnSync(cmd,args,{stdio:'inherit',shell:process.platform==='win32'})
  if (r.status !== 0) { failed = true; break }
}
process.exit(failed ? 1 : 0)
