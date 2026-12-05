# ELORIA — Development Rules

1. **Truthfulness & Non-Invention:** Never invent products, prices, stock, reviews, certificates, diamond specifications, business details, GST rates, shipping promises, policies, or credentials. Label any demo/seed data clearly.
2. **Secrets & Security:** Never commit secrets; use `.env.example` with safe placeholders. Never store raw card details. Enforce server-side authorization on every admin/staff operation.
3. **Architecture:** Keep domain rules out of presentation components. Maintain modular monolith boundaries (`src/modules/*`). Keep architecture/schema changes aligned with `.ai/` docs.
4. **Database Safety:** Do not apply migrations until schema decisions are reviewed and approved. Use decimal-safe money, explicit currency, constraints/indexes, and immutable historical snapshots for orders/invoices.
5. **UI & Accessibility:** Follow `ref/DESIGN (1).md` tokens. Semantic HTML, responsive layouts, visible focus states, keyboard accessibility, and `prefers-reduced-motion` support are mandatory. No dead buttons or fake forms.
6. **Documentation Discipline:** Update relevant `.ai/*.md` files in the same task whenever files, features, bugs, decisions, tests, or schema change.
7. **Verification:** Report only directly observed test/command results run after the final edit.
