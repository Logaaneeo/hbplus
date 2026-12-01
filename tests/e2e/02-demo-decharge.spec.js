import { test, expect } from '@playwright/test'
import { openDemo, attachRuntimeGuards } from './helpers.js'

test('démo : accès et saisie de décharge', async ({ page }) => {
  const guard = attachRuntimeGuards(page)

  await openDemo(page)

  // Le mode démo arrive d'abord sur le Dashboard.
  // On ouvre explicitement la Décharge avant de chercher la zone de saisie.
  const dechargeButton = page.getByRole('button', {
    name: /faire une décharge/i,
  }).first()

  await expect(dechargeButton).toBeVisible({ timeout: 20_000 })
  await dechargeButton.click()

  const textarea = page.locator('textarea').first()
  await expect(textarea).toBeVisible({ timeout: 20_000 })

  await textarea.fill(
    'Relancer Sophie jeudi à 14h pour le devis\n' +
    'Préparer la proposition commerciale\n' +
    'Penser à renouveler le contrat fournisseur'
  )

  await expect(
    page.getByRole('button', { name: /Analyser ma décharge/i })
  ).toBeVisible()

  guard.assertClean()
})
