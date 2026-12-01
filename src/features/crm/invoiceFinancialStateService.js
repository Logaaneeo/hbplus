/**
 * HB+ - Invoice Financial State Service
 *
 * Calcul financier pur d'une facture.
 *
 * INVARIANTS
 * ----------
 * - aucune lecture Supabase ;
 * - aucune mutation ;
 * - aucune dépendance React ;
 * - horloge injectable ;
 * - même entrée + même `now` = même résultat.
 */

export function computeInvoicePaymentState(
  invoice,
  payments = [],
  creditNotes = [],
  refunds = [],
  now = new Date()
) {
  const totalTtc = Number(
    invoice?.totalTtc ??
      invoice?.montant_ttc ??
      0
  )

  /*
   * Seuls les avoirs juridiquement émis
   * réduisent la créance de la facture.
   *
   * Un brouillon ne doit jamais modifier
   * le solde financier.
   */
  const creditedAmount =
    creditNotes.reduce(
      (sum, creditNote) => {
        const status =
          creditNote?.status ??
          creditNote?.statut ??
          'draft'

        if (
          status !== 'issued' &&
          status !== 'sent' &&
          status !== 'refunded'
        ) {
          return sum
        }

        return (
          sum +
          Number(
            creditNote?.totalTtc ??
              creditNote?.montant_ttc ??
              0
          )
        )
      },
      0
    )

  /*
   * Créance nette après avoirs.
   *
   * La facture originale reste inchangée :
   * on calcule uniquement son solde financier.
   */
  const netAmount = Math.max(
    totalTtc - creditedAmount,
    0
  )

  const paidAmount = payments.reduce(
    (sum, payment) =>
      sum +
      Number(
        payment?.amount ??
        payment?.montant ??
        0
      ),
    0
  )

  const refundedAmount = refunds.reduce(
    (sum, refund) =>
      sum +
      Number(
        refund?.amount ??
        refund?.montant ??
        0
      ),
    0
  )

  /*
   * Le paiement d'origine reste conservé.
   * Un remboursement est un flux inverse
   * distinct et traçable.
   */
  const netPaidAmount = Math.max(
    paidAmount - refundedAmount,
    0
  )

  const remainingAmount = Math.max(
    netAmount - netPaidAmount,
    0
  )

  const overpaidAmount = Math.max(
    netPaidAmount - netAmount,
    0
  )

  /*
   * Échéance :
   * - objets CRM normalisés => dueAt
   * - facture brute Supabase => date_echeance
   */
  const dueAt =
    invoice?.dueAt ??
    invoice?.date_echeance ??
    null

  let overdue = false
  let daysUntilDue = null
  let dueLabel = null

  if (dueAt) {
    const dueDate =
      new Date(`${String(dueAt).slice(0, 10)}T00:00:00`)

    const today =
      now instanceof Date
        ? new Date(now)
        : new Date(now)

    if (Number.isNaN(today.getTime())) {
      throw new Error(
        '[HB+ Invoice Payment] now invalide'
      )
    }

    today.setHours(0, 0, 0, 0)

    if (!Number.isNaN(dueDate.getTime())) {
      daysUntilDue = Math.round(
        (dueDate.getTime() - today.getTime()) /
          86400000
      )

      /*
       * Une facture entièrement payée
       * ne peut jamais être en retard.
       */
      overdue =
        remainingAmount > 0.005 &&
        daysUntilDue < 0

      if (remainingAmount <= 0.005) {
        dueLabel = 'Règlement effectué'
      } else if (daysUntilDue < 0) {
        const lateDays = Math.abs(daysUntilDue)

        dueLabel =
          `Échue depuis ${lateDays} ` +
          `${lateDays === 1 ? 'jour' : 'jours'}`
      } else if (daysUntilDue === 0) {
        dueLabel = "Échéance aujourd’hui"
      } else {
        dueLabel =
          `Dans ${daysUntilDue} ` +
          `${daysUntilDue === 1 ? 'jour' : 'jours'}`
      }
    }
  }

  let status = 'unpaid'
  let label = 'Non acquittée'

  if (
    netAmount <= 0.005 ||
    netPaidAmount >= netAmount - 0.005
  ) {
    status = 'paid'

    label =
      creditedAmount > 0
        ? 'Soldée'
        : 'Payée'
  } else if (
    netPaidAmount > 0 ||
    creditedAmount > 0
  ) {
    status = 'partial'

    label =
      creditedAmount > 0
        ? 'Partiellement soldée'
        : 'Partiellement acquittée'
  }

  return {
    status,
    label,
    totalTtc,
    creditedAmount,
    netAmount,
    paidAmount,
    refundedAmount,
    netPaidAmount,
    remainingAmount,
    overpaidAmount,
    dueAt,
    overdue,
    daysUntilDue,
    dueLabel,
  }
}
