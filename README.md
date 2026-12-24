This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Stripe Connect onboarding

The business payments workspace uses Stripe's Accounts v2 recipient configuration and embedded onboarding. Configure these variables in `.env.local` for development and in the deployment platform's secret settings for production:

- `STRIPE_SECRET_KEY`: server-only secret key for the Kinora Stripe sandbox or platform account.
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: publishable key from the same Stripe environment.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase service-role key used to persist private `business_integrations` rows. Never expose it to browser code or commit it.

Before onboarding connected businesses, enable Connect for the Stripe platform and accept the platform's negative-balance responsibility in Stripe Dashboard settings. The `account_creation_losses_collector_unavailable` restriction must be resolved with Stripe before affected businesses can receive payments. Checkout never falls back to collecting money without a ready destination account.

## Sandbox booking checkout

Checkout supports customer-owned accepted USD quotes: the outstanding deposit first, then the remaining balance. It uses Stripe-hosted Checkout and destination charges to one connected business. **Live checkout is deliberately blocked.** The app explicitly requests a zero application fee in this sandbox implementation; Stripe processing costs still apply. Production commission, refund/dispute operations and launch readiness remain separate decisions.

### Database setup

Apply `utils/sql/checkout.sql` once through your normal Supabase migration process after the existing `utils/sql/kinora.sql` schema. The patch is transactional and intended for a database with no previous checkout patch. Do not rerun the full base schema against an existing database. No remote database changes were made by the implementation.

The patch adds a private, RLS-enabled `payment_checkouts` table and two service-role-only RPCs. Reservations lock the booking row, calculate money from persisted payments/refunds, and hold the default calendar resource using the existing overlap constraint. Webhook reconciliation writes payment status, booking confirmation, calendar state and the event receipt in one transaction. Business members cannot change payment-managed calendar blocks directly.

### Environment

In addition to the Supabase and Stripe configuration above, configure:

- `STRIPE_SECRET_KEY`: `sk_test_...` or `rk_test_...` from the same Stripe sandbox as the connected recipient. Live keys are rejected.
- `STRIPE_WEBHOOK_SECRET`: the signing secret for the endpoint delivering sandbox payment events. Keep it server-only.
- `APP_URL`: the exact application origin, such as `http://localhost:3000` locally or an HTTPS deployment origin. No path, query, credentials or trailing route. Return addresses are never taken from browser input or request host headers.

The server key needs access to Accounts v2 retrieval, Checkout Sessions, expanded PaymentIntents and Charges. Prefer a correctly scoped restricted key. The recipient's `configuration.recipient.capabilities.stripe_balance.stripe_transfers.status` must be `active` at checkout creation.

### Webhook setup

Configure a platform sandbox webhook at `/api/stripe/webhook` for these events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

For local development, run the listener yourself in a terminal:

```bash
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:3000/api/stripe/webhook
```

Put the listener's signing secret directly into your local environment configuration; do not share it in chat. Restart the existing app when required by environment changes. CLI authentication alone does not configure the app's Stripe key or webhook secret. Keep the listener running while testing and use the listener secret rather than a Dashboard endpoint secret for forwarded events.

### Testing and recovery

Open an accepted booking as its customer at `/account/bookings/<booking-id>`. Choose Pay deposit, complete sandbox Checkout, then wait for the signed webhook to confirm the booking. Pay balance becomes available afterward. No-deposit accepted quotes go directly to balance checkout. Only amounts from $0.50 through $999,999.99 are supported per payment. Use Stripe's documented sandbox payment methods, never real payment details.

A return URL never marks a payment successful. Delayed methods remain pending until Stripe confirms their outcome. The page refreshes status while a payment is pending; customers can also refresh manually. Leaving checkout does not cancel the underlying session: Resume checkout reopens the same payment. Session expiration or terminal delayed failure releases an unpaid calendar hold, after the verified event arrives. Successful payments retain a booked calendar block.

If Stripe or Supabase is temporarily unavailable, retrying reuses the pending reservation and Stripe idempotency key rather than creating another payment. If session creation had an unknown outcome and its ID remains unrecorded for more than 23 hours, checkout stops for operator review instead of risking Stripe's idempotency retention window. Such an unresolved reservation intentionally retains its calendar hold. Operators must reconcile the Stripe session/payment identified by `kinora_payment_id` before changing a pending reservation; do not delete pending rows or release their holds blindly. Business/account archival and cancellations need an explicit expire-and-reconcile workflow before production use.

This slice does not initiate refunds or synchronize Dashboard-created refunds/disputes. The booking ledger continues to use existing `payment_refunds` records; those must be maintained by a separate trusted lifecycle integration before live launch. Test failed payments and expiration as well as successful deposit/balance payments. Verify duplicate delivery/concurrent reservations against a disposable migrated Supabase database before production: unit mocks do not establish database isolation or RLS correctness.

```bash
node --test utils/stripe/checkout.test.mjs
npm run lint
npx tsc --noEmit
npm run build
```

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
