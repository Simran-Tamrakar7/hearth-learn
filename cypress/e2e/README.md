# Cypress E2E — product grouping

Specs are grouped by **product**, not mixed in one flat `e2e/` root:

```text
cypress/e2e/
  Bizv2/         ← Bizlevate HRMS (auth, leave, payroll, …)
  webcrm/        ← WebCRM
  PrimeSales/    ← PrimeSales (add when journey data arrives)
```

Run one product:

```bash
npx cypress run --spec 'cypress/e2e/Bizv2/**/*.cy.ts'
npx cypress run --spec 'cypress/e2e/webcrm/**/*.cy.ts'
npx cypress run --spec 'cypress/e2e/PrimeSales/**/*.cy.ts'
```
