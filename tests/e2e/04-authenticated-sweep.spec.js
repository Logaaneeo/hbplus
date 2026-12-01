import { test, expect } from '@playwright/test'
import { attachRuntimeGuards, loginIfConfigured } from './helpers.js'

test('compte QA : sweep modules premium', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Sweep sidebar desktop')
  const guard = attachRuntimeGuards(page)
  const ok = await loginIfConfigured(page)
  test.skip(!ok, 'Définir HBPLUS_TEST_EMAIL et HBPLUS_TEST_PASSWORD pour activer ce test')
  for (const label of ["Aujourd'hui", "Banque d'idées", 'Mon entreprise', 'CRM', 'Planning', 'Réseau', 'Réglages']) {
    const button = page.getByRole('button', { name: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).first()
    if (await button.count()) {
      await button.click()
      await page.waitForTimeout(500)
      await expect(page.locator('body')).not.toContainText(/ERREUR REACT|Something went wrong/i)
    }
  }
  guard.assertClean()
})
