---
name: kinora-data-access
description: 'Generate or review Kinora fetchers, API requests, Next.js Route Handlers, Server Actions, Supabase queries, and typed data-access functions based on app/utils/sql/kinora.sql. Use when implementing reads, mutations, booking inquiries, quotes, availability, messages, business management, or payment and contract integrations while preserving RLS and tenant boundaries.'
argument-hint: 'Describe the resource, operation, caller, and whether you need a server fetcher, HTTP endpoint, or browser request.'
---

# Kinora Data Access

## Source of Truth

Read `app/utils/sql/kinora.sql` from the workspace root before generating code. Inspect the relevant table, foreign keys, checks, triggers, RLS policies, function bodies, and EXECUTE grants together. SQL comments describe intent; executable SQL determines what is actually enforced. Re-read it rather than treating this skill's summary as a frozen schema.

Read root `AGENTS.md`, applicable nested instructions, `package.json`, `tsconfig.json`, and the nearest existing data-access implementation. Before writing Next.js code, read the relevant installed guides under `node_modules/next/dist/docs/`, especially Route Handlers, data security, authentication, and caching. If local docs are missing, report that and use version-matched official documentation.

At skill creation, this app has Next.js App Router, TypeScript, React, and an `@/*` workspace-root alias. It has no database/auth client, validation library, fetcher conventions, or request layer. Supabase is implied by `auth`, `storage`, RLS, and Realtime in the SQL, not by an installed SDK. Do not claim setup exists or invent environment values, generated types, or imports.

## Workflow

1. Establish the resource, operation, caller (anonymous, customer, business owner/manager/staff, or trusted integration), expected DTO, and transport. Infer these from the request and nearby code; ask only when the choice affects authorization or scope.
2. Locate one neighboring implementation and its tests if they exist. State the governing SQL policy/RPC, a small proposed change, and the focused check that can disprove it before editing.
3. Choose the narrowest allowed access path from the resource map below. A missing policy is not permission. A `SECURITY DEFINER` function is not automatically a public application endpoint.
4. Reuse existing architecture. If none exists, use the minimal layout below, creating only the requested resource slice. Explain any required SDK/auth/type-generation prerequisite; configure it only within the user's authorized scope.
5. Implement explicit input validation, verified identity, authorization, a typed query or existing RPC call, a minimal output DTO, and consistent error handling. Keep transport code thin.
6. Immediately run the cheapest behavior-scoped check after the first edit. Then complete any adjacent work and run the relevant verification gates below.
7. Summarize changed files, access decisions, checks run, and any unverified database/integration prerequisites. Do not report a live query as tested without executing it.

## Minimal Architecture When No Convention Exists

These are proposed defaults, not pre-existing modules. Prefer a simpler subset when sufficient:

| Location | Responsibility |
| --- | --- |
| `app/utils/supabase/server.ts` | Request-scoped, cookie-aware, typed Supabase server client using the installed SSR API. |
| `app/utils/supabase/admin.ts` | Optional isolated privileged client for explicitly trusted operations only. Never imported by browser code. |
| `app/utils/data/<resource>.ts` | Server-only fetchers and mutation functions; explicit selects, authorization, DTO mapping, and database/RPC calls. |
| `app/types/database.ts` | Supabase-generated `Database` types from the matching database or local schema. |
| `app/types/<resource>.ts` | Public DTOs and deliberately restricted input contracts. |
| `app/api/<resource>/route.ts` | HTTP methods, request parsing/validation, authentication boundary, status codes, and response mapping. |
| `app/utils/requests/<resource>.ts` | Browser-safe typed HTTP wrappers, only when a browser or external caller needs an endpoint. |

Use `import 'server-only'` in database and privileged modules. Server Components call the server data layer directly, not the app's own HTTP endpoints. Route Handlers and Server Actions call the same authorized operations; neither transport is an authorization mechanism. Add a Server Action only when appropriate to an existing form workflow.

For new Supabase integration, use the supported `@supabase/supabase-js` and `@supabase/ssr` patterns after checking their installed APIs. Do not install unrelated fetching/state libraries by default. Keep browser SDK access, if already established, subject to the same RLS and DTO rules.

## Resource and Access Map

All ordinary reads and writes use a caller-scoped client so `auth.uid()` and RLS remain effective. Explicitly apply tenant/resource predicates as well; do not rely on an ID supplied by the browser to establish membership.

| Resource | Allowed application path and limitations |
| --- | --- |
| `profiles` | Read/update self only. Profile creation is an auth trigger. No role column. Explicitly allowlist editable identity fields. |
| `platform_admins` | Read own admin record only; no client writes. Never infer admin privileges from user metadata. |
| `businesses` | Anonymous reads: published and unarchived. Members may read their own unpublished/archived business. Authenticated creation derives `owner_id` from verified identity; trigger adds owner membership. Owner/manager updates only; archive instead of hard-delete. Do not expose ownership transfer through a generic update. |
| `business_members` | Team reads by members; inserts/updates/deletes by owners. Validate allowed roles and scope all changes to the authorized business. Preserve owner consistency; owner transfer/removal needs a designed workflow, not an unrestricted PATCH. |
| `business_integrations` | Owner-only reads at DB level, trusted server writes. Expose only necessary status booleans; never return Stripe account IDs, provider credentials, or arbitrary metadata to a public/browser DTO. |
| `preferred_vendors` | Public reads of approved links; either business's members can read their links. Venue owner/manager inserts invitations with `status = invited`; contractor owner/manager updates status to approved/declined/removed. Validate the existing invitation and keep relationship IDs immutable. No client delete policy. |
| `offerings` | Public reads require active offering and published, unarchived business. Members can read their business offerings. Owner/manager writes; pin business ownership and validate pricing fields. |
| `events` | Customer creates/updates own events; derive `customer_id`. Reads also allowed to members of a linked booking's business. No client delete policy. An event groups bookings; it is not itself a booking. |
| `bookings` | Participant reads only. Create inquiries, issue quotes, and accept quotes through the existing RPCs below. No direct user-scoped inserts, updates, or deletes. |
| `booking_line_items` | Participant reads; quote RPC creates pricing snapshots. Never accept generated `subtotal_cents` or mutate snapshots with ordinary table writes. |
| `availability_blocks` | Raw reads for business members; owner/manager writes. Public availability exclusively through `get_business_availability`. Never expose booking IDs or raw blocks publicly. |
| `contracts` | Participant reads. Writes need a designed trusted operation; there is no contract mutation RPC here. Signed contracts are immutable except the narrowly permitted superseding transition. |
| `contract_signatures` | Participant reads; immutable audit records. No signing RPC exists. Do not implement signing as a client table insert. |
| `payments` | Participant reads with safe DTOs; trusted lifecycle writes only. Never trust a browser's payment status, payer, amount, fee, or provider identifiers. |
| `payment_refunds` | Participant reads through the payment; trusted writes only. Validate aggregate refund bounds in the trusted workflow. |
| `stripe_webhook_events` | No client policies. Server-only webhook audit/idempotency storage, never a public CRUD resource. |
| `subscriptions` | Owner/manager reads; trusted server writes. Do not accept client plan/status changes as authoritative billing results. |
| `messages` | Participant reads/inserts; derive sender from verified identity. Body, attachments, and sender cannot be edited/deleted through ordinary clients. Read receipts use RPC. |

Policies are row-level, not column allowlists or complete business workflows. Do not spread an arbitrary request body into an insert/update. Do not advertise missing safeguards as enforced: business ownership immutability, invitation relationship immutability, and some cross-resource relationships require application checks or a separately authorized DB migration.

## Existing Callable RPCs

Use these exact argument names and SQL return shapes. Derive TypeScript argument/return types from the generated `Database` functions when available.

| Function | Arguments | SQL return | Caller and behavior |
| --- | --- | --- | --- |
| `get_business_availability` | `p_business_id`, `p_start_date`, `p_end_date`, optional `p_resource_key` (default `default`) | Rows of `busy_start`, `busy_end`, `availability_status` | Anonymous/authenticated. Published, unarchived businesses only; clipped busy intervals, excluding expired blocks. |
| `create_booking_inquiry` | `p_business_id`, `p_event_start`, `p_event_end`, optional `p_event_id`, `p_offering_id`, `p_notes`, `p_lead_source` (default `marketplace`) | UUID | Authenticated. Sets customer to `auth.uid()` and status to `inquiry`; validates event ownership, time order, and lead source. |
| `issue_booking_quote` | `p_booking_id`, `p_line_items`, `p_deposit_cents` | void | Business owner/manager. Only inquiry/quoted bookings; replaces line-item snapshots, computes totals, validates deposit, sets quoted. |
| `accept_booking_quote` | `p_booking_id` | void | Booking customer only. Quoted becomes `deposit_pending` when deposit is positive, otherwise `confirmed`. It does not set `accepted` or record a payment. |
| `mark_messages_read` | `p_booking_id` | integer count | Participant only; marks unread messages from the other party. |

Quote line items contain `title`, optional `description`, positive integer `quantity` (SQL default 1), nonnegative integer `unit_price_cents`, and optional `offering_id`. Do not send computed subtotal/total fields. Validate nonempty meaningful quote content and offering/business consistency; these are not all guaranteed by the RPC body.

Use caller-scoped authentication for these mutation RPCs, not an admin client with no user context. In particular, do not depend solely on `accept_booking_quote`'s nullable `auth.uid()` comparison: verify the caller is authenticated before invocation. Keep role/membership checks for privileged RPCs close to the operation, and retain DB checks.

Do not invent cancellation, completion, signing, payment, refund, subscription, or ownership-transfer RPCs. If the requested operation lacks a safe implementation, identify the gap and propose a narrowly scoped trusted operation or migration for approval. Never silently bypass it with the service role or change the schema to make generated CRUD work.

## Query and Request Contracts

- Use generated `Row`, `Insert`, `Update`, and function types as database building blocks, not unrestricted request-body contracts. DTOs and writable inputs must be explicit subsets. If types cannot be generated, disclose that and create only narrowly scoped schema-derived types; do not fake a complete generated file or use `any`.
- Preserve nullability, exact CHECK-constrained string unions, defaults, and generated fields. Prices/fees are integer cents, not floats. Validate safe integers and SQL integer bounds, quantities, percentages, UUIDs, bounded strings, arrays, and JSON shapes.
- Treat `date` as a calendar date, not a local-time conversion. Require timezone-bearing timestamps for `timestamptz`; enforce start < end and bounded availability ranges. Use half-open intervals `[start, end)` for overlap behavior.
- Validate offering/business, event/customer, and booking/resource relationships. The booking's composite FK enforces offering/business matching, but other tables do not necessarily have equivalent cross-resource checks.
- Use explicit columns and bounded pagination with deterministic ordering and a unique tie-breaker. Validate/allowlist filters and sort columns; never interpolate untrusted SQL or dynamic query syntax. Avoid N+1 reads and unrestricted nested selects.
- Check Supabase `error` before using `data`; distinguish not-found, empty list, permission failure, and database failure. Avoid leaking hidden resource existence or raw SQL/provider messages.
- Reuse existing response conventions. If absent, use JSON `{ data }` for success and `{ error: { code, message } }` for failure; list responses may include pagination metadata. Return suitable 400/401/403/404/409/500 statuses, and 201 for resource creation. Do not attach JSON to a 204 response.
- HTTP wrappers use native `fetch`, typed inputs/outputs, encoded path/query parameters, correct methods, JSON content headers where needed, `response.ok` checks, and optional `AbortSignal`. TypeScript casts alone do not validate untrusted JSON. Share or validate the response contract at the boundary.
- Cookie-authenticated writes need appropriate CSRF/origin protection; authorize every Route Handler and Server Action independently. Never put secrets in `NEXT_PUBLIC_*`, logs, serialized props, or browser imports.

## Caching and Trusted Integrations

- Inspect `next.config.ts` before choosing caching APIs. Cache Components may be enabled; follow the installed version's matching docs. Do not copy legacy `unstable_cache` or route-segment recipes blindly.
- Keep authenticated, tenant-specific, financial, and availability responses out of shared caches by default. Use `cache: 'no-store'` for sensitive HTTP fetches and appropriate private/no-store response headers. A fetch option does not control caching of direct database SDK calls.
- Public marketplace caching must be deliberate, with tenant-safe keys/tags and documented invalidation after relevant mutations. Never cache a user-scoped client/session or derive shared results from request cookies.
- Service-role credentials bypass RLS. Isolate them to trusted workflows with explicit authorization and minimal DTOs; never use them to fix a denied ordinary query.
- Stripe webhooks must verify signatures against the raw body before processing. Use the existing webhook event ID as part of a replay-safe design; a unique audit row alone does not make multi-step side effects atomic. Plan transactions/retries and provider idempotency before marking work complete.
- Private contract storage uses `private-contracts/{booking_id}/{filename}` with participant authorization and short-lived signed URLs when needed. Public media uses `public-media/{business_id}/{filename}`; member uploads and owner/manager deletes follow storage policies. Do not expose private documents through public URLs.
- Availability conflict enforcement is the DB exclusion constraint for active blocks. Do not replace it with a race-prone preflight check or assume `allow_overlapping_bookings` disables it. Expired holds are hidden by the public RPC but remain active for exclusion until explicitly deactivated; identify this lifecycle gap when implementing holds.

## Verification Gates

Use the existing test runner and helpers. Add focused coverage in a neighboring test file where practical; do not introduce a new testing framework solely for generated boilerplate.

- Validate success, malformed input, unauthenticated access, wrong tenant/role, and missing resources for the touched operation. Test returned DTOs for private-field leakage and forbidden writable fields.
- For RPC wrappers, verify exact argument names and return mapping, including empty/void results. For booking work, check invalid time ranges, cross-business offerings, quote state restrictions, deposit bounds, and the actual acceptance transition relevant to the change.
- For availability work, check adjacent half-open intervals, conflicts, expired holds, private versus public output, and unpublished businesses. For trusted writes, check retries/replays and that unverified callers cannot reach the privileged client.
- Run the narrow tests first, then the project's TypeScript/lint checks for touched code. Run a build when required by the changed integration. Unit mocks do not prove RLS; run DB-backed policy tests only against a configured disposable/local Supabase database, never production.
- When credentials, generated types, local DB, or test infrastructure are absent, state exactly which behavior remains unverified. Do not execute the schema script against a remote database as a validation shortcut.