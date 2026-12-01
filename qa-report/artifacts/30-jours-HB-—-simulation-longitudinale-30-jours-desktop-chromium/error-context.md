# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 30-jours.spec.js >> HB+ — simulation longitudinale 30 jours
- Location: tests/e2e/30-jours.spec.js:383:1

# Error details

```
Error: expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0
```

# Page snapshot

```yaml
- generic [ref=f29e3]:
  - complementary [ref=f29e4]:
    - generic [ref=f29e5]:
      - generic [ref=f29e6]:
        - generic [ref=f29e7]: HB
        - generic:
          - strong: HB+
      - navigation [ref=f29e8]:
        - button [ref=f29e9] [cursor=pointer]
        - button [ref=f29e16] [cursor=pointer]
        - button [ref=f29e22] [cursor=pointer]
        - button [ref=f29e26] [cursor=pointer]
        - button [ref=f29e35] [cursor=pointer]
        - button [ref=f29e39] [cursor=pointer]
    - generic [ref=f29e48]:
      - button "Réglages" [ref=f29e49] [cursor=pointer]
      - button "Déconnexion" [ref=f29e54] [cursor=pointer]
  - main [ref=f29e59]:
    - generic [ref=f29e60]:
      - generic [ref=f29e62]:
        - paragraph [ref=f29e70]: Session en cours
        - heading "Camille, tu avais commencé une décharge." [level=2] [ref=f29e71]
        - paragraph [ref=f29e72]: Tu peux reprendre là où tu t'es arrêté·e ou repartir de zéro.
        - generic [ref=f29e73]:
          - button "Reprendre" [ref=f29e74] [cursor=pointer]
          - button "Repartir de zéro" [ref=f29e75] [cursor=pointer]
      - generic [ref=f29e77]:
        - generic [ref=f29e79]:
          - generic [ref=f29e88]:
            - paragraph [ref=f29e89]: Décharge mentale
            - heading "Vide ton esprit, Camille." [level=1] [ref=f29e90]
            - paragraph [ref=f29e91]: Dépose tout ce qui t'occupe. N'organise rien · HB+ s'en charge.
          - textbox "Appeler mon client avant vendredi Finir le post LinkedIn Renouveler le contrat fournisseur..." [ref=f29e93]:
            - /placeholder: "Appeler mon client avant vendredi\nFinir le post LinkedIn\nRenouveler le contrat fournisseur..."
          - generic [ref=f29e95]:
            - button "Dicter" [ref=f29e96] [cursor=pointer]
            - generic [ref=f29e102]: Commence à écrire
          - generic [ref=f29e103]:
            - button "Aller à l'étape 1" [ref=f29e104] [cursor=pointer]
            - button "Aller à l'étape 2" [ref=f29e105] [cursor=pointer]
            - button "Aller à l'étape 3" [ref=f29e106] [cursor=pointer]
            - button "Aller à l'étape 4" [ref=f29e107] [cursor=pointer]
        - generic:
          - generic:
            - generic:
              - paragraph: Séparer
              - heading "HB+ vient de remettre de l’ordre." [level=2]
              - paragraph: Tu avais tout en tête. Maintenant, chaque pensée a sa place.
            - generic:
              - complementary "Avant le classement":
                - generic:
                  - generic: AVANT
                  - generic: Tout était mélangé
                - generic: Tes pensées étaient encore toutes ensemble.
                - generic: Ta décharge brute
              - generic [aria-hidden]:
                - generic: →
                - generic: HB+
              - generic "Après le classement par HB+":
                - generic:
                  - generic: APRÈS
                  - generic: Classé par HB+
                - generic:
                  - generic:
                    - generic:
                      - generic: Idées
                      - generic: vide
                    - generic: Rien ne pèse ici.
                  - generic:
                    - generic:
                      - generic: Tâches
                      - generic: vide
                    - generic: Rien ne pèse ici.
            - generic:
              - generic: ✦
              - paragraph:
                - text: Une pensée n’est pas au bon endroit ?
                - strong: Glisse-la simplement.
          - generic:
            - button "← Retour"
            - button "Continuer vers la suite →"
        - generic:
          - generic:
            - paragraph: Prioriser
            - heading "Voilà ce qui mérite ton attention." [level=1]
            - paragraph: HB+ a croisé l’importance de chaque pensée avec ce qu’il comprend de ton contexte actuel. Tu gardes le dernier mot.
            - generic:
              - button "Valider mon TOP 3 →" [disabled]
              - button "Modifier mon TOP 3"
              - button "← Revenir à Séparer"
        - generic:
          - generic:
            - paragraph: Clarté obtenue
            - heading "Camille, ton esprit est libéré." [level=1]
            - paragraph: 0 pensée stockée · Tu sais maintenant où concentrer ton énergie.
            - generic:
              - button "Voir mon cockpit →"
  - button "Faire une décharge mentale" [ref=f29e108] [cursor=pointer]:
    - generic [ref=f29e110]: Décharge
  - button "Besoin d’aide ?" [ref=f29e111] [cursor=pointer]
```

# Test source

```ts
  434 |       await stabiliserParcoursHB(page, index)
  435 |       console.log('  [SESSION] stabilisation : OK')
  436 |     }
  437 | 
  438 |     const entree = {
  439 |       jour: jour.jour,
  440 |       date: jour.date,
  441 |       intention: jour.intention,
  442 |       decharges: [],
  443 |       status: 'PASS',
  444 |     }
  445 | 
  446 |     try {
  447 |       for (const texte of jour.decharges) {
  448 |         console.log('  [DECHARGE] préparation : début')
  449 |         await stabiliserParcoursHB(page, index)
  450 |         console.log('  [DECHARGE] préparation : OK')
  451 | 
  452 |         const beforeErrors = runtimeErrors.length
  453 | 
  454 |         console.log('  [DECHARGE] exécution : début')
  455 |         const body = await Promise.race([
  456 |           executerDecharge(page, texte),
  457 |           new Promise((_, reject) =>
  458 |             setTimeout(
  459 |               () => reject(new Error(
  460 |                 'TIMEOUT QA : executerDecharge bloquée plus de 60 secondes'
  461 |               )),
  462 |               60_000
  463 |             )
  464 |           ),
  465 |         ])
  466 |         console.log('  [DECHARGE] exécution : OK')
  467 | 
  468 |         entree.decharges.push({
  469 |           texte,
  470 |           interfaceApresAnalyse: body.slice(0, 5000),
  471 |           nouvellesErreursRuntime:
  472 |             runtimeErrors.slice(beforeErrors),
  473 |         })
  474 | 
  475 |         // Le test longitudinal ne clique pas arbitrairement
  476 |         // sur les décisions métier proposées par Brain.
  477 |         // Il vérifie d'abord que l'analyse est exploitable.
  478 |         expect(body.length).toBeGreaterThan(50)
  479 | 
  480 |         // Retour au dashboard pour reproduire une reprise d'usage.
  481 |         const dashboard =
  482 |           page.getByText(/Aujourd'hui/i).first()
  483 | 
  484 |         if (await dashboard.isVisible().catch(() => false)) {
  485 |           await dashboard.click()
  486 |           await page.waitForTimeout(300)
  487 |         }
  488 |       }
  489 |     } catch (error) {
  490 |       entree.status = 'FAIL'
  491 |       entree.error = String(error?.stack || error)
  492 | 
  493 |       rapport.erreurs.push({
  494 |         jour: jour.jour,
  495 |         error: entree.error,
  496 |       })
  497 | 
  498 |       // Capture immédiatement l'état fautif mais continue
  499 |       // le mois afin d'obtenir un diagnostic longitudinal.
  500 |       await page.screenshot({
  501 |         path: `qa-report/jour-${String(jour.jour).padStart(2, '0')}-FAIL.png`,
  502 |         fullPage: true,
  503 |       }).catch(() => {})
  504 |     }
  505 | 
  506 |     rapport.jours.push(entree)
  507 | 
  508 |     fs.mkdirSync('qa-report', { recursive: true })
  509 |     fs.writeFileSync(
  510 |       'qa-report/simulation-30-jours.json',
  511 |       JSON.stringify(rapport, null, 2)
  512 |     )
  513 |   }
  514 | 
  515 |   rapport.finishedAt = new Date().toISOString()
  516 |   rapport.runtimeErrors = runtimeErrors
  517 | 
  518 |   fs.writeFileSync(
  519 |     'qa-report/simulation-30-jours.json',
  520 |     JSON.stringify(rapport, null, 2)
  521 |   )
  522 | 
  523 |   const passed = rapport.jours.filter(j => j.status === 'PASS').length
  524 |   const failed = rapport.jours.filter(j => j.status === 'FAIL').length
  525 | 
  526 |   console.log('\n========================================')
  527 |   console.log('HB+ — SIMULATION 30 JOURS TERMINÉE')
  528 |   console.log(`Jours PASS : ${passed}/30`)
  529 |   console.log(`Jours FAIL : ${failed}/30`)
  530 |   console.log(`Erreurs runtime capturées : ${runtimeErrors.length}`)
  531 |   console.log('Rapport : qa-report/simulation-30-jours.json')
  532 |   console.log('========================================\n')
  533 | 
> 534 |   expect(passed).toBeGreaterThan(0)
      |                  ^ Error: expect(received).toBeGreaterThan(expected)
  535 | })
  536 | 
```