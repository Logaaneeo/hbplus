import { test, expect } from '@playwright/test'
import { attachRuntimeGuards } from './helpers.js'

test('écran de connexion + validations', async ({ page }) => {
  const guard = attachRuntimeGuards(page)
  await page.goto('/')
  await expect(page.getByText('Vide ton esprit. Retrouve ta clarté.')).toBeVisible()
  await page.getByRole('button', { name: 'Entrer dans HB+' }).click()
  await expect(page.getByText('Email et mot de passe obligatoires.')).toBeVisible()
  await page.getByRole('button', { name: 'Inscription' }).click()
  await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeVisible()
  guard.assertClean()
})
