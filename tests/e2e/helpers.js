import { expect } from '@playwright/test'

export function attachRuntimeGuards(page) {
  const errors = []
  page.on('pageerror', e => errors.push(`PAGEERROR: ${e.message}`))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`CONSOLE: ${msg.text()}`)
  })
  return {
    assertClean() {
      const relevant = errors.filter(x => !/favicon|Failed to load resource.*404/i.test(x))
      expect(relevant, `Erreurs runtime détectées:\n${relevant.join('\n')}`).toEqual([])
    },
  }
}

export async function openDemo(page) {
  await page.goto('/')
  const demo = page.getByRole('button', { name: /Essayer HB\+ sans compte/i })
  await expect(demo).toBeVisible()
  await demo.click()
}

export async function loginIfConfigured(page) {
  const email = process.env.HBPLUS_TEST_EMAIL
  const password = process.env.HBPLUS_TEST_PASSWORD
  if (!email || !password) return false
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe').fill(password)
  await page.getByRole('button', { name: /Entrer dans HB\+/i }).click()
  await expect(page.locator('.hb-sidebar')).toBeVisible({ timeout: 20_000 })
  return true
}
