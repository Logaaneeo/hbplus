import { spawn } from 'node:child_process'

const child = spawn(
  'npx',
  [
    'playwright',
    'test',
    'tests/e2e/30-jours.spec.js',
    '--project=desktop-chromium',
    '--workers=1',
    '--reporter=list',
  ],
  {
    stdio: 'inherit',
    env: process.env,
    shell: false,
  }
)

child.on('exit', code => process.exit(code ?? 1))
