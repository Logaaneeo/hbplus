import { test, expect } from '@playwright/test'
import { attachRuntimeGuards, openDemo } from './helpers.js'

test('démo desktop : navigation principale disponible sans crash', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Navigation desktop')
  const guard = attachRuntimeGuards(page)
  await openDemo(page)
  const sidebar = page.locator('.hb-sidebar')
  await expect(sidebar).toBeVisible({ timeout: 20_000 })
  for (const label of ["Aujourd'hui", "Banque d'idées", 'Mon entreprise', 'CRM']) {
    const item = sidebar.getByRole('button', { name: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') })
    if (await item.count()) {
      await item.click()
      await page.waitForTimeout(350)
      await expect(page.locator('body')).not.toContainText('ERREUR REACT')
    }
  }
  guard.assertClean()
})
