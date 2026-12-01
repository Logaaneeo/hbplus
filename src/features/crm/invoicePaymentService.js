import { supabase } from '../../services/supabase/client.js'

export {
  computeInvoicePaymentState,
} from './invoiceFinancialStateService.js'

async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error
  if (!user?.id) {
    throw new Error('Utilisateur non connecté')
  }

  return user
}

export async function loadInvoicePayments(invoiceId) {
  const user = await getCurrentUser()

  if (!invoiceId) {
    return []
  }

  const { data, error } = await supabase
    .from('crm_facture_paiements')
    .select('*')
    .eq('utilisateur_id', user.id)
    .eq('facture_id', invoiceId)
    .order('date_paiement', {
      ascending: true,
    })
    .order('created_at', {
      ascending: true,
    })

  if (error) throw error

  return data || []
}

export async function addInvoicePayment(
  invoiceId,
  {
    amount,
    date,
    method = '',
    reference = '',
    note = '',
  }
) {
  const user = await getCurrentUser()

  const numericAmount = Number(amount)

  if (!invoiceId) {
    throw new Error('Facture manquante')
  }

  if (
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0
  ) {
    throw new Error(
      'Le montant du paiement doit être supérieur à 0.'
    )
  }

  const { error } = await supabase
    .from('crm_facture_paiements')
    .insert({
      utilisateur_id: user.id,
      facture_id: invoiceId,
      montant: numericAmount,
      date_paiement:
        date ||
        new Date().toISOString().slice(0, 10),
      mode_paiement:
        method.trim() || null,
      reference:
        reference.trim() || null,
      note:
        note.trim() || null,
    })

  if (error) throw error
}

export async function deleteInvoicePayment(paymentId) {
  const user = await getCurrentUser()

  if (!paymentId) {
    throw new Error('Paiement manquant')
  }

  const { error } = await supabase
    .from('crm_facture_paiements')
    .delete()
    .eq('id', paymentId)
    .eq('utilisateur_id', user.id)

  if (error) throw error
}


export async function loadInvoiceRefunds(invoiceId) {
  const user = await getCurrentUser()

  if (!invoiceId) {
    return []
  }

  const { data, error } = await supabase
    .from('crm_facture_remboursements')
    .select('*')
    .eq('utilisateur_id', user.id)
    .eq('facture_id', invoiceId)
    .order('date_remboursement', {
      ascending: true,
    })
    .order('created_at', {
      ascending: true,
    })

  if (error) throw error

  return data || []
}


export async function addInvoiceRefund(
  invoiceId,
  {
    amount,
    date,
    method = '',
    reference = '',
    note = '',
    creditNoteId = null,
  }
) {
  const user = await getCurrentUser()

  const numericAmount = Number(amount)

  if (!invoiceId) {
    throw new Error('Facture manquante')
  }

  if (
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0
  ) {
    throw new Error(
      'Le montant du remboursement doit être supérieur à 0.'
    )
  }

  const { data, error } = await supabase
    .from('crm_facture_remboursements')
    .insert({
      utilisateur_id: user.id,
      facture_id: invoiceId,
      avoir_id:
        creditNoteId
          ? Number(creditNoteId)
          : null,
      montant: numericAmount,
      date_remboursement:
        date ||
        new Date().toISOString().slice(0, 10),
      mode_remboursement:
        method.trim() || null,
      reference:
        reference.trim() || null,
      note:
        note.trim() || null,
    })
    .select()
    .single()

  if (error) throw error

  return data
}


export async function deleteInvoiceRefund(refundId) {
  const user = await getCurrentUser()

  if (!refundId) {
    throw new Error('Remboursement manquant')
  }

  const { error } = await supabase
    .from('crm_facture_remboursements')
    .delete()
    .eq('id', refundId)
    .eq('utilisateur_id', user.id)

  if (error) throw error
}

