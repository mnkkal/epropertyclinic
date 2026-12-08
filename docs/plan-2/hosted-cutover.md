# Plan 2 — Hosted Supabase & PostgreSQL Cutover Runbook

This document details the production cutover procedure for moving Vassgo Jaipur from the local-first PostgreSQL architecture to hosted Supabase / PostgreSQL.

> [!IMPORTANT]
> **Strict Prerequisite**: Do NOT execute any step in this runbook until authorized. The local-first implementation operates with remote connections disabled by default (`PC_ENV=local`).

---

## 1. Architecture Overview

- **Schemas**: `app` (application domain) and `ops` (operational backup/restore/gates)
- **Tables**: 29 `app` tables, 9 `ops` tables
- **Connection Model**: Bounded connection pooling with statement timeouts (5s) and `prepare: false` (transaction pooler / PgBouncer compatible).
- **Integrity**: Deferrable ordering constraints (`property_media_order_uq DEFERRABLE INITIALLY DEFERRED`), foreign keys with RESTRICT on business parents, CASCADE only on join children.
- **Privacy by Construction**: Private verification documents are separated from public media assets, stored in private storage buckets, and audited via `app.document_access_logs`.

---

## 2. Pre-Cutover Configuration & Environment Variables

When ready to connect to hosted Supabase, set the following environment variables in production:

```env
PC_ENV=production
PC_ALLOW_REMOTE_CONNECTIONS=true

# Hosted PostgreSQL Direct Connection (for migrations and administrative tasks)
DATABASE_MIGRATION_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres

# Hosted PostgreSQL Transaction Pooler (for Next.js serverless route handlers)
DATABASE_URL=postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true

# Supabase Storage & Service API
SUPABASE_URL=https://[PROJECT_REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=[SERVICE_ROLE_KEY]

# Media & Backup Providers
MEDIA_PROVIDER=local # or 'cloudinary' / 'supabase_storage'
BACKUP_PROVIDER=local # or 's3' / 'minio'
ADMIN_SECRET=[STRONG_32_CHAR_SECRET]
```

---

## 3. Ordered SQL Migration Execution

The SQL migrations in `supabase/migrations/` are versioned and idempotent.

Run them via the Supabase CLI:

```bash
# Verify local status
npx supabase migration list

# Apply ordered migrations to hosted database
npx supabase db push --db-url "$DATABASE_MIGRATION_URL"
```

### Applied Migrations:
1. `20261120000001_create_schemas_and_roles.sql`:
   - Creates schemas `app` and `ops`
   - Configures least-privilege role permissions for `service_role`
2. `20261120000002_create_app_tables.sql`:
   - Creates 29 application domain tables with indexes and constraints
   - Applies Section 11 deferrable ordering constraint on `app.property_media`
3. `20261120000003_create_ops_tables.sql`:
   - Creates 9 operational tables (`backup_policies`, `backup_runs`, `system_write_gate`, etc.)
   - Initializes system write gate (`ops.system_write_gate`) in unlocked state
4. `20261120000004_seed_jaipur_reference_data.sql`:
   - Seeds Jaipur city (`00000000-0000-0000-0000-000000000001`), 20 approved localities with pincodes, and 16 standard amenities

---

## 4. Production Data Migration (Offline Import)

The deterministic migration CLI migrates legacy data without duplicate ID collision:

```bash
# 1. Inspect source data
npm run legacy:inspect

# 2. Simulate full migration in transaction (dry-run, validates all FKs and OCC constraints)
DATABASE_URL="$DATABASE_MIGRATION_URL" npm run legacy:import:dry-run

# 3. Commit data migration to hosted PostgreSQL
DATABASE_URL="$DATABASE_MIGRATION_URL" npm run legacy:import:local
```

### Expected Output Counts:
- Users: 8
- User Roles: 8
- Properties: 10
- Property Addresses: 10
- Property Details: 10
- Property Terms: 10
- Property Media: 20
- Property Cover Media: 10
- Property Aliases: 10
- Verification Documents: 8
- Callback Requests: 2
- Listing Drafts: 2
- Notifications: 6
- Document Access Logs: 7

---

## 5. Verification & Health Checks

1. Verify admin stats:
   ```bash
   curl -H "x-admin-token: $ADMIN_TOKEN" https://[DOMAIN]/api/admin/stats
   ```
2. Verify listings API:
   ```bash
   curl https://[DOMAIN]/api/properties
   ```
3. Verify public listing code lookup:
   ```bash
   curl https://[DOMAIN]/api/properties/VSG-JPR-1001
   ```

---

## 6. Emergency Rollback & Maintenance Locking

If an anomaly occurs during deployment, lock write operations immediately via the durable write gate:

```sql
UPDATE ops.system_write_gate
SET is_locked = TRUE, reason = 'Emergency maintenance lock', locked_at = NOW()
WHERE id = 1;
```

To unlock once resolved:

```sql
UPDATE ops.system_write_gate
SET is_locked = FALSE, reason = 'System operational', locked_at = NULL
WHERE id = 1;
```
