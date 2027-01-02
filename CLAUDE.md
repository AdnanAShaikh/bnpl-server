# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run server` — dev server (nodemon + tsx, watches `src/`)
- `npm start` — production: runs `prisma migrate deploy` then boots `src/server.js`
- `npm run seed` — runs `prisma/seed.js`
- `npx prisma migrate dev --name <name>` — create a new migration during development (the top of `prisma/schema.prisma` has a sample invocation)
- `npx prisma generate` — regenerate the Prisma client (also runs automatically on `npm install` via `postinstall`)

There is no test runner, linter, or build step configured. `.js` files are executed directly by `tsx` (ESM, `"type": "module"`).

## Architecture

### Two parallel auth realms, one codebase
The server authenticates **two separate frontends** against the same `User` table, distinguished by the user's `role`:

- **Admin realm** — the admin dashboard. Cookies: `admin_token` (15m access) + `admin_refresh_token` (30d). Secrets: `ADMIN_ACCESS_SECRET`, `ADMIN_REFRESH_SECRET`.
- **BNPL realm** — the merchant + buyer portal. Cookies: `bnpl_token` + `bnpl_refresh_token`. Secrets: `BNPL_ACCESS_SECRET`, `BNPL_REFRESH_SECRET`.

Both realms share `authController.js`, `issueSession()`, and `logoutController`. The realm is selected per-route by the `protect(...)` middleware argument: `protect("admin")`, `protect("bnpl")`, or `protect("any")` (tries admin cookie first, then bnpl). All login/logout/verify/refresh endpoints live together under `/api/auth` in `adminAuthRoutes.js` despite the name.

When touching auth cookies, **the options passed to `res.clearCookie` must exactly match those passed to `res.cookie`** (path, secure, sameSite). A mismatch — e.g. setting with `sameSite: "none"` but clearing with `"strict"` — causes the browser to silently ignore the clear, so logout appears to work but refresh re-authenticates the user.

### Role gating
Three layers stack on each protected route:
1. `protect(realm)` — verifies the JWT cookie, loads the user, checks `isDisabled`, and compares `decoded.tokenVersion` against `user.tokenVersion` (bumping `tokenVersion` in the DB invalidates all existing sessions for that user).
2. `adminOnly` — requires `req.user.role === "ADMIN"`.
3. `requireRole("BUYER" | "MERCHANT" | ...)` — role-specific endpoints.

`protect` also eagerly loads `buyer: { id }` and `merchant: { id }` so downstream controllers can read `req.user.buyer.id` / `req.user.merchant.id` without an extra query.

A separate `AccessRole` table holds fine-grained admin permissions as a JSON blob (`permissions`), referenced by `User.accessRoleId`. That is distinct from the coarse `Role` enum.

### Personal access tokens (headless / MCP auth)
Alongside the cookie session, `protect(realm)` accepts a **Personal Access Token** (PAT) in an `Authorization: Bearer <token>` header. This is what lets the `bnpl-mcp` server (and any server-to-server caller) act as a user without a browser cookie — a buyer/merchant mints a PAT in the portal's Settings screen and pastes it into Claude's custom connector. See [`src/middlewares/authMiddleware.js`](src/middlewares/authMiddleware.js) (`authenticateWithPat`), [`src/utils/pat.js`](src/utils/pat.js), [`src/controllers/patController.js`](src/controllers/patController.js) and [`src/routes/patRoutes.js`](src/routes/patRoutes.js), and the auth doc in [`../documentation/auth-token-rotation-and-versioning.txt`](../documentation/auth-token-rotation-and-versioning.txt) (section 10).

Key invariants — **do not weaken these**:
- **Read-only by construction.** `authenticateWithPat` rejects any non-`GET` request with 403 *before* looking the token up. A PAT can never reach a write route, even one that forgets its own role gate. This is the backstop that makes the whole MCP surface safe.
- **Bearer is tried before cookies.** In `protect`, an `Authorization: Bearer` header whose value `looksLikePat` goes down the PAT path; any other Bearer value falls through to the cookie path.
- **Same realm split as cookies.** `REALM_ROLES` maps `admin → [ADMIN]`, `bnpl → [MERCHANT, BUYER]`, `any → all`. A bnpl PAT can never satisfy an `admin` route and vice-versa.
- **Hashed at rest.** Only `sha256(raw)` (hex) is stored (`tokenHash`), plus `lastFour` for display. The raw `bnpl_pat_…` value is returned exactly once at creation and never again.
- **Minting is cookie-only.** `POST /api/pat` and `DELETE /api/pat/:id` are writes, so a (read-only) PAT cannot mint or revoke tokens — a real web session is required. `GET /api/pat/whoami` and `GET /api/pat` are readable by a PAT (that's how the MCP server resolves the caller).
- Revocation (`revokedAt`), expiry (`expiresAt`, null = never) and the user's `isDisabled` flag are all checked on every PAT request; a best-effort `lastUsedAt` stamp is written without blocking the request. `req.authVia = "pat"` marks the request for any downstream logic that needs to know.

### Domain model (Prisma)
- `User` is the auth record; a user is **exactly one of** ADMIN / MERCHANT / BUYER (enum `Role`). MERCHANT users have a `Merchant` row; BUYER users have a `Buyer` row.
- `Merchant` and `Buyer` each own their own `CompanyDetails` and `PowerOfAttorney` row (1:1, not shared across users — same shape, different data). Both go through an `OnboardingStatus` lifecycle: `DRAFT → PENDING_APPROVAL → APPROVED | REJECTED | SUSPENDED`.
- `Product` belongs to a `Merchant`. `Order` ties `Product + Buyer + Merchant + PaymentPlan` together and carries denormalized pricing (`unitPrice`, `profitRate`, `profitAmount`, `totalAmount`, `installmentAmount`) captured at order time so later plan edits don't retroactively change orders.
- `PaymentPlan.eligibleBuyers` is an explicit many-to-many (`BuyerEligiblePlans`) — a buyer can only choose from plans they are listed on.
- `Buyer.creditLimit` is the Gate-2 underwriting field; orders should be validated against it.
- `PersonalAccessToken` belongs to a `User` (`onDelete: Cascade`) and backs headless/MCP auth: `tokenHash` (unique sha256), `lastFour`, `scope` (default `"read"`), optional `expiresAt` / `revokedAt`, and a `lastUsedAt` stamp. See the PAT section under "Role gating".

### Routes layout
Base is `/api`. The module names don't always match the mount path:

| File | Mounted at |
|---|---|
| `adminAuthRoutes.js` | `/api/auth` (login, logout, verify, refresh, OTP, forgot-password — **both** realms) |
| `adminUserRoutes.js` | `/api/adminUser` |
| `buyerRoutes.js` | `/api/buyer` |
| `merchantRoutes.js` | `/api/merchant` |
| `productRoutes.js` | `/api/product` |
| `orderRoutes.js` | `/api/order` |
| `paymentPlanRoutes.js` | `/api/payment-plan` |
| `documentRoutes.js` | `/api/document` |
| `roleRoutes.js` | `/api/role` (AccessRole CRUD) |
| `patRoutes.js` | `/api/pat` (personal access tokens — `GET /whoami`, `GET /` list, `POST /` create, `DELETE /:id` revoke; all `protect("any")`) |
| `paymentRoutes.js` | `/api/payment` (buyer installment payments — `GET /order/:orderId/schedule`, `GET /statement` (account ledger), `POST /installment/:installmentId/checkout`; all `protect("bnpl")` + `requireRole("BUYER")`) |
| `walletRoutes.js` | `/api/wallet` (merchant payout ledger — `GET /`; `protect("bnpl")` + `requireRole("MERCHANT")`) |

### CORS / cookies
`src/app.js` hard-codes the allowed origins list (currently the two Render deployments). Local dev origins (`localhost:5173`, `5175`) are present but commented out — uncomment to work with a local frontend. `credentials: true` is required because auth is cookie-based; the frontend must send `credentials: "include"` on every request.

### File uploads & external services
- `multer` is used for uploads (see `documentController.js`); storage goes to Firebase via `src/utils/firebase.js` using the service account in `src/utils/serviceAccount.js`.
- Transactional email uses Resend (`RESEND_API_KEY`) — see the OTP / forgot-password flows in `authController.js`.

### Order status state machine
Order status is a free-form `String` but transitions are **enforced** in code. `ALLOWED_TRANSITIONS` + the exported `canTransition(from, to, order)` helper in `orderController.js` are the single source of truth: PENDING_REVIEW→[UNDER_REVIEW,REJECTED,CANCELLED], UNDER_REVIEW→[APPROVED,REJECTED,PENDING_REVIEW], APPROVED→[ACTIVE,REJECTED], ACTIVE→[COMPLETED,DEFAULTED]; COMPLETED/REJECTED/CANCELLED/DEFAULTED are terminal. `updateOrderStatusController` 409s on a same-status set or an illegal jump. **`APPROVED → ACTIVE` is refused unless `order.merchantConfirmed`** — disbursement must never bypass the merchant's fulfillment response. `canTransition` is exported because `settlePayment()` reuses it for the automatic `ACTIVE → COMPLETED` once the last installment is paid. Mirror this map in `bnpl-admin` (EditOrderScreen filters the status options the same way). Full walk-through: `../documentation/order-flow.txt`.

### Installment payments (mock gateway)
Buyers repay an `ACTIVE` order in fixed installments. (Full feature write-up, including the buyer statement and merchant wallet: `../documentation/installment-payments-and-ledgers.txt`.) There is **no real payment gateway** — this is a mimic (Stripe was removed; the real production gateway will be a Saudi portal added later). Flow:

- When an order transitions to `ACTIVE` (`updateOrderStatusController`), `createScheduleIfMissing` (`src/utils/installments.js`) generates the `Installment` schedule — one row per installment, fixed `installmentAmount`, due dates spaced by `installmentFrequency`. Idempotent.
- `POST /api/payment/installment/:id/checkout` validates the **next unpaid** installment (paid in sequence; early payment allowed, no due-date gate), creates a `Payment` row, and **settles it immediately** via `settlePayment()` in `paymentController.js`. It returns a `url` to the portal success page (`${BNPL_PORTAL_URL}/buyer/payment/success`) so the client flow mimics a redirect-based gateway.
- `settlePayment()` is the **seam** where a real gateway's confirmation (webhook / redirect verify) would plug in: it marks the `Payment`/`Installment` `PAID` and, when all installments are paid, moves the order `ACTIVE → COMPLETED` through `canTransition`. The `Payment` model carries gateway-neutral `providerSessionId` / `providerRef` columns for a future real gateway.
- `GET /api/payment/statement` returns the buyer's **account ledger**: a CHARGE entry when each financing goes live (dated `disbursedAt ?? approvedAt ?? createdAt`, `+totalAmount`) and a PAYMENT entry per settled installment (dated `paidAt`, `−amount`), across all ACTIVE/COMPLETED/DEFAULTED orders, with a running account balance. Read-only, so it is PAT/MCP-readable. It derives entirely from existing `Order`/`Installment` data — there is no separate ledger table.
- `GET /api/wallet` (merchant) is the payout-side mirror: a **DISBURSEMENT** ledger entry of `costAmount` (what the merchant is owed for the goods — `unitPrice × quantity`; the platform keeps `profitAmount`) for every order that has gone live (`ACTIVE`/`COMPLETED`/`DEFAULTED`, dated by the order's `disbursedAt`, which is stamped on the `ACTIVE` transition), a running balance, plus a `pendingAmount` for `APPROVED`-but-not-yet-active orders. Like the buyer statement it derives from `Order` data — no wallet/ledger table — and is read-only, so PAT/MCP-readable. There is **no withdrawal flow**, so `availableBalance` == total received; adding withdrawals/fees would need a real `WalletEntry` table (mutable balance).
- **Shariah invariant — do not add interest or late fees.** Installment amounts are the fixed Murabaha snapshot. `DEFAULTED` is a manual admin status change once an installment is overdue past the grace period (`DEFAULT_GRACE_DAYS`, 14); it never adds a monetary penalty. Overdue is a derived flag only.

### Environment
Required: `DATABASE_URL`, `ADMIN_ACCESS_SECRET`, `ADMIN_REFRESH_SECRET`, `BNPL_ACCESS_SECRET`, `BNPL_REFRESH_SECRET`, `JWT_RESET_PASSWORD_ADMIN`, `JWT_RESET_PASSWORD_BNPL` (sign/verify the short-lived — 7 min — forgot-password reset token, per realm — sign side in `authController.js`, verify side in `protectResetPasswordRoute.js`; full flow in `../documentation/password-reset-flow.txt`), `RESEND_API_KEY`, `BNPL_PORTAL_URL` (buyer-portal origin for the payment success/cancel redirects — see "Installment payments" below), plus Firebase service-account values. `PORT` defaults to 5000. The server logs on boot whether `DATABASE_URL` points at localhost or a cloud DB.
