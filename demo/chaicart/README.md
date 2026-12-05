# ChaiCart

ChaiCart is a standalone Next.js tea store backed by a local SQLite file. It is a scanner fixture with deliberate privacy gaps. Use fictional data for signup and checkout.

From this directory, use Node.js 20.19+ and pnpm:

```sh
pnpm install --frozen-lockfile
pnpm db:seed     # Optional. Creates one fictional user, address and order.
pnpm dev
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001). The dev command creates the SQLite tables and generates the Prisma client. Sign up in the browser, place an order and view your order history. Signup starts a browser session. The seeded records are for database and scanner inspection.

For a sample signup, use `Local Test Customer`, `shopper@chaicart.example`, `0000000000` and `2000-01-01`. Leave PAN blank. Use `0 Fictional Tea Lane`, `Example City` and `000000` at checkout.

See [PLANTED_ISSUES.md](PLANTED_ISSUES.md) for the check mapping.