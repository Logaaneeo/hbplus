export function renderEmailTemplate(
  template,
  context = {}
) {
  if (!template) {
    return {
      subject: '',
      body: '',
    }
  }

  const values = {
    prenom:
      context.firstName ??
      context.prenom ??
      '',

    nom:
      context.lastName ??
      context.nom ??
      '',

    entreprise:
      context.company ??
      context.entreprise ??
      '',

    email:
      context.email ??
      '',

    numero_devis:
      context.quoteNumber ??
      context.numero_devis ??
      '',

    numero_facture:
      context.invoiceNumber ??
      context.numero_facture ??
      '',

    numero_avoir:
      context.creditNoteNumber ??
      context.numero_avoir ??
      '',
  }

  const render =
    (input = '') =>
      String(input)
        .replace(
          /\{\{([a-zA-Z0-9_]+)\}\}/g,
          (
            fullMatch,
            variableName
          ) => {
            if (
              Object.prototype
                .hasOwnProperty
                .call(
                  values,
                  variableName
                )
            ) {
              return String(
                values[
                  variableName
                ] ?? ''
              )
            }

            /*
             * Variable inconnue :
             * elle reste visible pour
             * éviter toute suppression
             * silencieuse.
             */
            return fullMatch
          }
        )

  return {
    subject:
      render(
        template.subjectTemplate
      ),

    body:
      render(
        template.bodyTemplate
      ),
  }
}
