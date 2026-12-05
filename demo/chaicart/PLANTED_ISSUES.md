# Planted privacy gaps

These gaps are intentional fixtures for Pravah. Use synthetic data in ChaiCart.

| Check | Planted gap | Where to inspect |
| --- | --- | --- |
| PV-01 | Checkout writes the buyer's phone and delivery address to Winston. | [Checkout action](app/actions.ts), [logger](lib/logger.ts) |
| PV-02 | Users have no account deletion or erasure route. | [App routes](app), [Prisma schema](prisma/schema.prisma) |
| PV-03 | Users have no route to export their own data. | [App routes](app), [order history](app/orders/page.tsx) |
| PV-04 | Signup stores personal data without recording consent or purpose. | [Signup action](app/actions.ts), [Prisma schema](prisma/schema.prisma) |
| PV-05 | Checkout passes the buyer's email and phone to a local stand-in for a third-party analytics SDK. The stub discards its input and makes no network requests. | [Checkout action](app/actions.ts), [analytics stub](lib/analytics.ts) |
| PV-06 | Signup collects date of birth and accepts minors without parental consent handling. | [Signup form](app/signup/page.tsx), [signup action](app/actions.ts) |
| PV-07 | The Winston console transport has no configured log retention. | [Logger](lib/logger.ts) |
| PV-08 | ChaiCart has no breach or incident response runbook. | [Demo documentation](README.md) |