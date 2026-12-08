# Vassgo Jaipur — Plan 2 Local-First Architecture

Welcome to Vassgo Jaipur running on the **Plan 2 Local-First Relational Architecture**.

This version completely replaces monolithic JSON storage (`.vassgo-data/db.json` / `vassgo_store.master_db`) with typed PostgreSQL schemas (`app` and `ops`), atomic commands, optimistic concurrency control (OCC), and local media storage.

---

## 🚀 Quick Start (Zero External Dependencies)

Vassgo runs locally using embedded PostgreSQL 16 WASM (via PGlite) with zero external setup required.

```bash
# 1. Inspect existing legacy JSON data
npm run legacy:inspect

# 2. Simulate migration in an isolated transaction (dry run)
npm run legacy:import:dry-run

# 3. Import legacy records into the local PostgreSQL database
npm run legacy:import:local

# 4. Start local development server
npm run dev
```

---

## 🧪 Testing Suite

Run all automated unit and integration tests locally:

```bash
# Run unit tests (environment isolation, local storage provider)
npm run test:unit

# Run full PostgreSQL integration suite (schemas, migrations, OCC, deferrable constraints, backups)
npm run test:integration
```

---

## 🏛️ Architectural Foundations

### 1. Database Schemas
- **`app` schema**: Core business entities (29 tables)
  - `cities`, `localities`, `users`, `user_roles`, `tenant_preferences`
  - `properties`, `property_addresses`, `property_details`, `property_terms`, `property_amenities`
  - `media_assets`, `asset_locations`, `property_media`, `property_cover_media`
  - `verification_documents`, `document_access_logs`
  - `enquiries`, `viewings`, `favorites`, `notifications`, `property_reports`
  - `callback_requests`, `callback_events`, `listing_drafts`, `property_status_history`, `property_suspensions`
  - `property_id_aliases`, `request_idempotency`, `rate_limit_buckets`, `audit_events`
- **`ops` schema**: Operational backups, restores, and system locks (9 tables)
  - `backup_policies`, `backup_destinations`, `backup_runs`, `backup_artifacts`, `backup_items`
  - `asset_backup_holds`, `restore_runs`, `restore_items`, `system_write_gate`

### 2. Photo Ordering Concurrency
Section 11 deferrable unique constraint:
```sql
CONSTRAINT property_media_order_uq UNIQUE (property_id, sort_order) DEFERRABLE INITIALLY DEFERRED
```
Allows atomic photo swaps (e.g., photo 0 <-> photo 1) in a single transaction without transient collision errors.

### 3. Server Environment Isolation Guard
`src/lib/env/server.ts` guarantees that in local development (`PC_ENV=local`), any attempt to connect to a remote target (`*.supabase.co`, AWS, Cloudinary) fails closed before any network socket is opened.

### 4. Thin Compatibility Facade
`src/lib/server-db.ts` acts as a thin asynchronous facade delegating directly to:
- `propertyRepository` (`src/lib/repositories/property.repository.ts`)
- `userRepository` (`src/lib/repositories/user.repository.ts`)
- `enquiryRepository` (`src/lib/repositories/enquiry.repository.ts`)
- `viewingRepository` (`src/lib/repositories/viewing.repository.ts`)
- `callbackRepository` (`src/lib/repositories/callback.repository.ts`)
- `draftRepository` (`src/lib/repositories/draft.repository.ts`)
- `notificationRepository` (`src/lib/repositories/notification.repository.ts`)
- `reportRepository` (`src/lib/repositories/report.repository.ts`)
- `favoriteRepository` (`src/lib/repositories/favorite.repository.ts`)
- `verificationRepository` (`src/lib/repositories/verification.repository.ts`)

---

## 🔒 Security & Privacy by Construction

- **Private Documents**: ID proofs and property ownership deeds are marked `visibility = 'private'` and stored separately from public property photos.
- **Access Logging**: Every view or delete of a verification document records an immutable entry in `app.document_access_logs`.
- **Stateless Tokens**: User sessions and admin authorization use HMAC SHA-256 signatures derived from `ADMIN_SECRET`.
- **System Write Gate**: Emergency maintenance lock in `ops.system_write_gate` prevents writes during migrations or restore operations.

---

## 📦 Hosted Cutover Runbook

For deploying this schema to hosted Supabase / PostgreSQL in the future, see [docs/plan-2/hosted-cutover.md](file:///d:/Work/vassgo/vassgo-jaipur/docs/plan-2/hosted-cutover.md).
