import test from 'node:test'
import assert from 'node:assert/strict'
import { etatDuJour } from './etatDuJour.js'

const contextes = [
  { jour: 1, debut_min: 390, fin_min: 540, sphere: 'perso', label: 'Famille' },
  { jour: 1, debut_min: 540, fin_min: 1005, sphere: 'pro', label: 'Entreprise' },
  { jour: 1, debut_min: 1005, fin_min: 1320, sphere: 'perso', label: 'Famille' },
]
const D = '2026-07-20' // un lundi
const evenements = [
  { id: 1, date: D, heure: '08:20', titre: 'Départ école' },
  { id: 2, date: D, heure: '11:00', titre: 'RDV Sophie' },
  { id: 3, date: '2026-07-25', heure: '10:00', titre: 'Autre jour (à ignorer)' },
]
const top3 = [
  { id: 'a', texte: 'Relancer le devis', sphere: 'pro', traite: false },
  { id: 'b', texte: 'Signer le mot', sphere: 'perso', traite: false },
]

test('mode actuel = Entreprise à 10:30', () => {
  const e = etatDuJour({ contextes, evenements, top3, prenom: 'Logane' }, { min: 630, jour: 1 }, D)
  assert.equal(e.contexteActuel.sphere, 'pro')
  assert.equal(e.salutation, 'Bonjour Logane.')
})

test('priorité du moment suit le contexte actif (pro à 10:30)', () => {
  const e = etatDuJour({ contextes, evenements, top3 }, { min: 630, jour: 1 }, D)
  assert.equal(e.prioriteDuMoment.id, 'a') // l'item pro, pas le perso
})

test('résumé de journée = modes + événements, chronologique', () => {
  const e = etatDuJour({ contextes, evenements, top3 }, { min: 630, jour: 1 }, D)
  const heures = e.resumeJournee.map((s) => s.heure)
  assert.deepEqual(heures, ['06:30', '08:20', '09:00', '11:00', '16:45'])
})

test('événements du jour uniquement (les autres jours ignorés)', () => {
  const e = etatDuJour({ contextes, evenements, top3 }, { min: 630, jour: 1 }, D)
  assert.equal(e.momentsCles.length, 2)
  assert.equal(e.momentsCles[0].passe, true)  // 08:20 < 10:30
  assert.equal(e.momentsCles[1].passe, false) // 11:00 > 10:30
})

test('ton = chargée (>= 2 moments + une bascule à venir)', () => {
  // à 10:30 il reste la bascule Entreprise→Famille à 16:45
  const e = etatDuJour({ contextes, evenements, top3 }, { min: 630, jour: 1 }, D)
  assert.equal(e.tonJournee, 'chargee')
  assert.match(e.reassurance, /dense/)
})

test('ton = vide (aucun événement, aucune priorité)', () => {
  const e = etatDuJour({ contextes, evenements: [], top3: [] }, { min: 630, jour: 1 }, D)
  assert.equal(e.tonJournee, 'vide')
  assert.match(e.reassurance, /libre/)
})

test('ton = calme (une priorite sans evenement)', () => {
  const e = etatDuJour({ contextes, evenements: [], top3 }, { min: 630, jour: 1 }, D)
  assert.equal(e.tonJournee, 'calme')
})

test('robuste : données vides / absurdes ne plantent pas', () => {
  const e = etatDuJour({}, { min: 630, jour: 1 }, D)
  assert.equal(e.contexteActuel, null)
  assert.equal(e.prochaineBascule, null)
  assert.equal(e.tonJournee, 'vide')
  assert.equal(e.momentsCles.length, 0)
})