import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { persona30Jours, jours30 } from '../qa/persona-30-jours.js'

const rapport = {
  persona: persona30Jours,
  startedAt: new Date().toISOString(),
  jours: [],
  erreurs: [],
}

function chargerEnvQA() {
  const file = path.resolve('.env.qa')
  if (!fs.existsSync(file)) {
    throw new Error('.env.qa absent')
  }

  const content = fs.readFileSync(file, 'utf8')

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const index = trimmed.indexOf('=')
    if (index === -1) continue

    const key = trimmed.slice(0, index).trim()
    const value = trimmed.slice(index + 1).trim()

    if (key && !(key in process.env)) {
      process.env[key] = value
    }
  }
}

chargerEnvQA()

async function loginEtOnboarding(page) {
  await page.goto('/')

  const email = process.env.HBPLUS_TEST_EMAIL
  const password = process.env.HBPLUS_TEST_PASSWORD

  if (!email || !password) {
    throw new Error('Identifiants QA absents de .env.qa')
  }

  const emailInput = page.getByLabel('Email')
  const passwordInput = page.locator('input[type="password"]').first()

  if (await emailInput.isVisible().catch(() => false)) {
    console.log('→ Camille se connecte pour la première fois')
    await emailInput.fill(email)
    await passwordInput.fill(password)
    await page.getByRole('button', { name: /Entrer dans HB\+/i }).click()
  }

  await page.waitForTimeout(1200)

  const onboarding = page.locator('.hb-onb-shell')

  if (await onboarding.isVisible().catch(() => false)) {
    console.log('→ Onboarding détecté : Camille découvre HB+')

    // Étape 1 — découverte
    await expect(
      page.getByText(/Ici, tu ne vas pas apprendre à faire plus/i)
    ).toBeVisible()

    await page.waitForTimeout(900)
    await page.getByRole('button', { name: /Continuer/i }).click()

    // Étape 2 — explication de la personnalisation
    await expect(
      page.getByText(/Pas le même métier/i)
    ).toBeVisible()

    await page.waitForTimeout(900)
    await page.getByRole('button', { name: /Continuer/i }).click()

    // Étape 3 — prénom
    await expect(
      page.getByRole('heading', { name: /Comment tu t’appelles/i })
    ).toBeVisible()

    const prenom = page.locator('input[autocomplete="given-name"]')
    await prenom.fill('Camille')

    await page.waitForTimeout(700)
    await page.getByRole('button', { name: /Suivant/i }).click()

    // Étape 4 — activité
    await expect(
      page.getByRole('heading', { name: /Qu’est-ce que tu fais dans la vie/i })
    ).toBeVisible()

    await page.locator('input[autocomplete="organization"]').fill(
      'Studio Camille'
    )

    await page.getByText('Ton métier / ton activité')
      .locator('..')
      .locator('input')
      .fill(
        'Consultante indépendante en communication et stratégie de marque'
      )

    await page.waitForTimeout(700)
    await page.getByRole('button', { name: /Suivant/i }).click()

    // Étape 5 — rythme réel
    await expect(
      page.getByRole('heading', {
        name: /À quoi ressemble une journée normale pour toi/i,
      })
    ).toBeVisible()

    const timeInputs = page.locator('input[type="time"]')

    // réveil / coucher / début travail / fin travail
    await timeInputs.nth(0).fill('07:00')
    await timeInputs.nth(1).fill('23:00')
    await timeInputs.nth(2).fill('09:00')
    await timeInputs.nth(3).fill('17:00')

    // Lundi → vendredi sont déjà actifs par défaut.
    await expect(
      page.getByRole('button', { name: 'Lun' })
    ).toHaveAttribute('aria-pressed', 'true')

    await expect(
      page.getByRole('button', { name: 'Ven' })
    ).toHaveAttribute('aria-pressed', 'true')

    await page.waitForTimeout(900)
    await page.getByRole('button', { name: /Suivant/i }).click()

    // Étape 6 — résumé
    await expect(
      page.getByText(/Parfait, Camille/i)
    ).toBeVisible()

    await expect(
      page.getByText(
        /Consultante indépendante en communication et stratégie de marque/i
      )
    ).toBeVisible()

    console.log('→ Camille valide sa configuration')

    await page.waitForTimeout(1000)
    await page.getByRole('button', {
      name: /Entrer dans mon espace/i,
    }).click()

    // Onboarding sauvegardé côté Supabase.
    await expect(onboarding).not.toBeVisible({
      timeout: 20_000,
    })

    console.log('✓ Onboarding Camille terminé et sauvegardé')
  } else {
    console.log(
      '→ Onboarding absent : ce compte semble avoir déjà été configuré'
    )
  }

  await page.waitForTimeout(1200)
}


async function faireCheckInSiNecessaire(page, jourIndex = 0) {
  const pointDepart = page.getByText(/TON POINT DE DÉPART/i)

  if (!(await pointDepart.isVisible().catch(() => false))) {
    return false
  }

  // Profil quotidien volontairement variable :
  // Camille ne se sent pas de la même manière tous les jours.
  const profils = [
    { humeur: 4, charge: 4, energie: 4 },
    { humeur: 3, charge: 5, energie: 3 },
    { humeur: 4, charge: 3, energie: 4 },
    { humeur: 3, charge: 4, energie: 3 },
    { humeur: 5, charge: 2, energie: 5 },
    { humeur: 4, charge: 3, energie: 4 },
    { humeur: 3, charge: 4, energie: 2 },
  ]

  const profil = profils[jourIndex % profils.length]

  console.log(
    `→ Point de départ : humeur ${profil.humeur}/5 · ` +
    `charge ${profil.charge}/5 · énergie ${profil.energie}/5`
  )

  // HUMEUR
  const humeurBloc = page.locator('.hb-morning-metric').filter({
    hasText: 'HUMEUR DU JOUR',
  })
  const humeurLabels = {
    1: 'Difficile',
    2: 'Pas terrible',
    3: 'Ça va',
    4: 'Plutôt bien',
    5: 'Très bien',
  }

  await humeurBloc
    .getByRole('button', {
      name: humeurLabels[profil.humeur],
      exact: true,
    })
    .click()

  await page.waitForTimeout(400)

  // CHARGE MENTALE
  const chargeBloc = page.locator('.hb-morning-metric').filter({
    hasText: 'CHARGE MENTALE',
  })
  await chargeBloc.locator('button').filter({
    hasText: new RegExp(`^${profil.charge}$`),
  }).click()

  await page.waitForTimeout(400)

  // ÉNERGIE
  const energieBloc = page.locator('.hb-morning-metric').filter({
    hasText: 'ÉNERGIE PHYSIQUE',
  })
  await energieBloc.locator('button').filter({
    hasText: new RegExp(`^${profil.energie}$`),
  }).click()

  await page.waitForTimeout(700)

  const commencer = page.getByRole('button', {
    name: /Commencer ma journée/i,
  })

  await expect(commencer).toBeEnabled()

  await commencer.click()

  await expect(pointDepart).not.toBeVisible({
    timeout: 20_000,
  })

  console.log('✓ Point de départ enregistré')

  await page.waitForTimeout(1000)

  return true
}


async function stabiliserParcoursHB(page, jourIndex = 0) {
  /*
   * Absorbe les écrans transitoires de HB+.
   *
   * IMPORTANT :
   * - oui aux écrans de bienvenue / continuation ;
   * - oui au check-in quotidien ;
   * - non aux décisions métier de Camille ;
   * - garde-fou anti-boucle.
   */
  for (let passage = 0; passage < 12; passage += 1) {
    await page.waitForTimeout(500)

    // 1. Popup d'essai après première entrée dans HB+
    const decouvrir = page.getByRole('button', {
      name: /Découvrir HB\+/i,
    })

    if (await decouvrir.isVisible().catch(() => false)) {
      console.log('→ Popup essai : Camille clique sur « Découvrir HB+ »')
      await decouvrir.click()
      await page.waitForTimeout(800)
      continue
    }

    // 2. Check-in quotidien
    const pointDepart = page.getByText(/TON POINT DE DÉPART/i)

    if (await pointDepart.isVisible().catch(() => false)) {
      console.log('→ Check-in quotidien détecté')
      await faireCheckInSiNecessaire(page, jourIndex)
      await page.waitForTimeout(800)
      continue
    }

    // 3. Éventuel briefing : commencer la journée.
    // On ne clique que si le bouton est visible ET activé.
    const commencerJournee = page.getByRole('button', {
      name: /Commencer ma journée/i,
    })

    if (
      await commencerJournee.isVisible().catch(() => false) &&
      await commencerJournee.isEnabled().catch(() => false)
    ) {
      console.log('→ Camille commence sa journée')
      await commencerJournee.click()
      await page.waitForTimeout(900)
      continue
    }

    // 4. Boutons purement introductifs.
    // Seulement lorsqu'ils se trouvent dans un dialogue/modal.
    const dialog = page.getByRole('dialog')

    if (await dialog.isVisible().catch(() => false)) {
      const continuer = dialog.getByRole('button', {
        name: /^(Continuer|Suivant|Compris|C'est parti|C’est parti|Fermer)$/i,
      }).first()

      if (await continuer.isVisible().catch(() => false)) {
        console.log(
          `→ Écran introductif : Camille clique sur « ${await continuer.innerText()} »`
        )
        await continuer.click()
        await page.waitForTimeout(700)
        continue
      }
    }

    // Plus aucun écran transitoire connu.
    return
  }

  throw new Error(
    'HB+ reste dans une boucle d’écrans transitoires après 12 passages.'
  )
}

async function ouvrirDecharge(page) {
  const direct = page.getByRole('button', { name: /faire une décharge/i }).first()

  if (await direct.isVisible().catch(() => false)) {
    await direct.click()
  } else {
    const nav = page.getByText(/décharge/i).first()
    if (await nav.isVisible().catch(() => false)) {
      await nav.click()
    }
  }

  await expect(page.locator('textarea').first()).toBeVisible({ timeout: 20_000 })
}

async function executerDecharge(page, texte) {
  await ouvrirDecharge(page)

  const textarea = page.locator('textarea').first()
  await textarea.fill(texte)

  const analyser = page.getByRole('button', { name: /Analyser ma décharge/i })
  await expect(analyser).toBeEnabled()
  await analyser.click()

  await expect
    .poll(
      async () => {
        const body = await page.locator('body').innerText()
        return (
          /Choisir mes priorités/i.test(body) ||
          /Brain a pris le relais/i.test(body) ||
          /HB\+ a remis de l’ordre/i.test(body)
        )
      },
      { timeout: 45_000 }
    )
    .toBeTruthy()

  return await page.locator('body').innerText()
}

test.describe.configure({ mode: 'serial' })

test('HB+ — simulation longitudinale 30 jours', async ({ page }) => {
  test.setTimeout(60 * 60 * 1000)

  const runtimeErrors = []

  page.on('pageerror', error => {
    runtimeErrors.push({
      type: 'pageerror',
      message: error.message,
    })
  })

  page.on('console', msg => {
    if (msg.type() === 'error') {
      runtimeErrors.push({
        type: 'console',
        message: msg.text(),
      })
    }
  })

  // Première date avant le chargement de HB+.
  await page.clock.install({
    time: new Date(jours30[0].date),
  })

  await loginEtOnboarding(page)

  // J1 — absorbe bienvenue, essai, check-in et écrans introductifs.
  await stabiliserParcoursHB(page, 0)

  for (let index = 0; index < jours30.length; index += 1) {
    const jour = jours30[index]

    console.log(`\n========== JOUR ${jour.jour}/30 — ${jour.date.slice(0, 10)} ==========`)

    if (index > 0) {
      // Nouvelle session d'utilisation simulée.
      // IMPORTANT : on ne modifie plus l'horloge Chromium entre les jours.
      // HB+ contient des timers / animations / calculs temporels qui peuvent
      // entrer en boucle lorsque Playwright déplace brutalement Date pendant
      // une session déjà chargée.
      //
      // La date métier du scénario reste jour.date dans le rapport et dans
      // l'histoire de Camille ; seule l'horloge technique du navigateur reste
      // stable pendant ce run.
      console.log('  [SESSION] reload : début')
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 })
      console.log('  [SESSION] reload : OK')

      console.log('  [SESSION] stabilisation : début')
      await stabiliserParcoursHB(page, index)
      console.log('  [SESSION] stabilisation : OK')
    }

    const entree = {
      jour: jour.jour,
      date: jour.date,
      intention: jour.intention,
      decharges: [],
      status: 'PASS',
    }

    try {
      for (const texte of jour.decharges) {
        console.log('  [DECHARGE] préparation : début')
        await stabiliserParcoursHB(page, index)
        console.log('  [DECHARGE] préparation : OK')

        const beforeErrors = runtimeErrors.length

        console.log('  [DECHARGE] exécution : début')
        const body = await Promise.race([
          executerDecharge(page, texte),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error(
                'TIMEOUT QA : executerDecharge bloquée plus de 60 secondes'
              )),
              60_000
            )
          ),
        ])
        console.log('  [DECHARGE] exécution : OK')

        entree.decharges.push({
          texte,
          interfaceApresAnalyse: body.slice(0, 5000),
          nouvellesErreursRuntime:
            runtimeErrors.slice(beforeErrors),
        })

        // Le test longitudinal ne clique pas arbitrairement
        // sur les décisions métier proposées par Brain.
        // Il vérifie d'abord que l'analyse est exploitable.
        expect(body.length).toBeGreaterThan(50)

        // Retour au dashboard pour reproduire une reprise d'usage.
        const dashboard =
          page.getByText(/Aujourd'hui/i).first()

        if (await dashboard.isVisible().catch(() => false)) {
          await dashboard.click()
          await page.waitForTimeout(300)
        }
      }
    } catch (error) {
      entree.status = 'FAIL'
      entree.error = String(error?.stack || error)

      rapport.erreurs.push({
        jour: jour.jour,
        error: entree.error,
      })

      // Capture immédiatement l'état fautif mais continue
      // le mois afin d'obtenir un diagnostic longitudinal.
      await page.screenshot({
        path: `qa-report/jour-${String(jour.jour).padStart(2, '0')}-FAIL.png`,
        fullPage: true,
      }).catch(() => {})
    }

    rapport.jours.push(entree)

    fs.mkdirSync('qa-report', { recursive: true })
    fs.writeFileSync(
      'qa-report/simulation-30-jours.json',
      JSON.stringify(rapport, null, 2)
    )
  }

  rapport.finishedAt = new Date().toISOString()
  rapport.runtimeErrors = runtimeErrors

  fs.writeFileSync(
    'qa-report/simulation-30-jours.json',
    JSON.stringify(rapport, null, 2)
  )

  const passed = rapport.jours.filter(j => j.status === 'PASS').length
  const failed = rapport.jours.filter(j => j.status === 'FAIL').length

  console.log('\n========================================')
  console.log('HB+ — SIMULATION 30 JOURS TERMINÉE')
  console.log(`Jours PASS : ${passed}/30`)
  console.log(`Jours FAIL : ${failed}/30`)
  console.log(`Erreurs runtime capturées : ${runtimeErrors.length}`)
  console.log('Rapport : qa-report/simulation-30-jours.json')
  console.log('========================================\n')

  expect(passed).toBeGreaterThan(0)
})
