# Security and Privacy Baseline

## Non-negotiable rules

- Never commit API keys, passwords, access tokens, private keys, OTPs, payment secrets, database URLs or production exports.
- Never use real customer birth details, identity documents or payment data in test fixtures.
- Do not expose pandit verification documents or customer records through public URLs.
- Do not trust client-side role checks; authorize every protected API request server-side.
- Do not mark a payment successful based only on a browser redirect. Verify signed provider webhooks and reconcile payment state.
- Do not store card data; use the payment provider's hosted/approved payment flow.

## Access control

- Apply least privilege to customer, pandit, reviewer, support, finance and administrator roles.
- Require stronger authentication for privileged accounts.
- Record changes to verification status, service pricing, refunds, settlements, permissions and financial records in an append-only audit trail.
- Separate finance approval from routine support actions where operationally feasible.

## Personal data

- Collect only data needed for a stated service.
- Explain why birth date, birth time and birthplace are requested for Jyotish services.
- Restrict access to personal and birth data by role and purpose.
- Define retention, correction, export and deletion processes before launch.
- Obtain appropriate consent for notifications and third-party sharing.

## Payments and marketplace finance

- Verify webhook signatures and event timestamps.
- Make webhook processing idempotent and resistant to replay.
- Keep platform commission, pandit payable, gateway fees, taxes and refund liabilities distinct.
- Reconcile provider settlements with internal ledger entries.
- Do not promise automated partner payouts until the payment provider approves and the complete settlement flow is tested.

## Release checklist

- [ ] Dependency and secret scan
- [ ] Authentication and authorization tests
- [ ] Input validation and rate-limit tests
- [ ] Payment webhook signature and replay tests
- [ ] Private file access tests
- [ ] Backup and restore test
- [ ] Error/log review for personal-data leakage
- [ ] Production smoke test and rollback plan
