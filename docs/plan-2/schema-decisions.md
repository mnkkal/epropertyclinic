# Plan 2 — Relational Schema Architecture & Decisions

**Architecture Standard**: PostgreSQL 16+ via Supabase / local PostgreSQL  
**Schemas**:
- `app`: Application core business entities, security rules, indexes, and constraints.
- `ops`: Operational backup runs, artifacts, holds, restore engine, and write gates.
- **Data API Exposure**: Exposed schemas = `public` ONLY. `app` and `ops` are NEVER exposed directly to PostgREST/GraphQL. Access is mediated exclusively by server-side repositories/services using least-privilege connection roles.

---

## 1. Table Inventory (`app` schema)

1. `app.cities`: City registry (`id UUID`, `name VARCHAR`, `slug VARCHAR`, `state VARCHAR`).
2. `app.localities`: Jaipur localities (`id UUID`, `city_id UUID`, `name VARCHAR`, `slug VARCHAR`, `pincodes TEXT[]`).
3. `app.users`: User accounts (`id UUID`, `name VARCHAR`, `email VARCHAR`, `phone VARCHAR`, `account_status VARCHAR`, `kyc_status VARCHAR`, `version INT`).
4. `app.user_roles`: User role assignments (`user_id UUID`, `role VARCHAR`, `admin_staff_role VARCHAR`, `created_at TIMESTAMPTZ`).
5. `app.tenant_preferences`: Tenant search filters and move-in criteria.
6. `app.media_assets`: Uploaded photos, videos, and private PDFs (`id UUID`, `owner_id UUID`, `purpose VARCHAR`, `mime_type VARCHAR`, `byte_size BIGINT`, `visibility VARCHAR`).
7. `app.asset_locations`: Provider storage locations (`asset_id UUID`, `provider VARCHAR`, `bucket VARCHAR`, `storage_key VARCHAR`, `public_id VARCHAR`).
8. `app.properties`: Core listing entity (`id UUID`, `listing_code VARCHAR`, `slug VARCHAR`, `landlord_id UUID`, `title VARCHAR`, `status VARCHAR`, `version INT`, `views_count INT`).
9. `app.property_addresses`: Precise private address, coordinates, landmark, locality.
10. `app.property_details`: BHK, property type, area, floor, total floors, furnishing, parking, facing.
11. `app.property_terms`: Rent, deposit, maintenance, water/electricity utilities, preferred tenants, contact hours.
12. `app.property_media`: Ordered photo/video attachments (`property_id UUID`, `asset_id UUID`, `sort_order SMALLINT`).
13. `app.property_cover_media`: 1-to-1 cover photo binding `(property_id, asset_id)` referencing `app.property_media`.
14. `app.property_id_aliases`: Historical legacy lookup table `(legacy_id, property_id)`.
15. `app.verification_documents`: Private ownership & identity documents (`id UUID`, `owner_id UUID`, `property_id UUID`, `asset_id UUID`, `doc_type VARCHAR`, `skip_reason VARCHAR`).
16. `app.document_access_logs`: Immutable read/delete audit log for private verification documents.
17. `app.listing_drafts`: Active wizard step form state (`id UUID`, `user_id UUID`, `step INT`, `form_data JSONB`, `version INT`).
18. `app.property_status_history`: Moderation timeline events (`property_id UUID`, `actor UUID/TEXT`, `from_status VARCHAR`, `to_status VARCHAR`, `reason VARCHAR`).
19. `app.property_suspensions`: Take-down windows and automatic restore state.
20. `app.enquiries`: Inquiries sent by tenants/guests (`id UUID`, `property_id UUID`, `landlord_id UUID`, `sender_id UUID`, `message TEXT`).
21. `app.viewings`: Scheduled property visits (`id UUID`, `property_id UUID`, `preferred_date DATE`, `preferred_time_slot VARCHAR`, `status VARCHAR`).
22. `app.favorites`: Saved properties join table `(user_id UUID, property_id UUID)`.
23. `app.notifications`: User notifications (`id UUID`, `user_id UUID`, `title VARCHAR`, `message TEXT`, `is_read BOOLEAN`).
24. `app.callback_requests`: "Need Help" call back queue (`id UUID`, `request_code VARCHAR`, `mobile VARCHAR`, `status VARCHAR`).
25. `app.callback_events`: Callback handling timeline & note updates.
26. `app.property_reports`: Listing flags and violation investigations.
27. `app.request_idempotency`: Central command deduplication table `(scope VARCHAR, actor_id VARCHAR, idempotency_key VARCHAR)`.
28. `app.rate_limit_buckets`: Atomic rate limiting counters `(scope VARCHAR, subject_hash VARCHAR, window_start TIMESTAMPTZ)`.
29. `app.audit_events`: System audit events and deletion tombstones.

---

## 2. Table Inventory (`ops` schema)

1. `ops.backup_policies`: Backup schedules and retention parameters.
2. `ops.backup_destinations`: Storage destinations (local directory, private S3/MinIO bucket).
3. `ops.backup_runs`: Execution runs (`id UUID`, `scope VARCHAR`, `status VARCHAR`, `started_at TIMESTAMPTZ`).
4. `ops.backup_artifacts`: Physical backup files (`id UUID`, `run_id UUID`, `artifact_kind VARCHAR`, `byte_size BIGINT`, `checksum_sha256 VARCHAR`).
5. `ops.backup_items`: Individual assets / files included in a backup archive.
6. `ops.asset_backup_holds`: Temporary retention holds preventing deletion races while a backup run is active.
7. `ops.restore_runs`: Restore execution sessions (`id UUID`, `source_run_id UUID`, `mode VARCHAR`, `status VARCHAR`).
8. `ops.restore_items`: Restored entities and reconciliation records.
9. `ops.system_write_gate`: Application-wide durable write gate flag (`is_locked BOOLEAN`, `reason VARCHAR`, `locked_at TIMESTAMPTZ`).

---

## 3. Key Integrity Constraints & Decisions

### Photo Ordering Constraint
As required by Section 11 of the architecture specification:
```sql
CONSTRAINT property_media_order_uq
  UNIQUE (property_id, sort_order)
  DEFERRABLE INITIALLY DEFERRED;
```
This guarantees that multi-photo drag-and-drop moves or a `0 <-> 1` cover swap execute atomically in a single transaction without premature constraint violation, while verifying unique, contiguous ordering at transaction commit.

### Optimistic Concurrency Control
All mutable entities (`app.properties`, `app.listing_drafts`, `app.users`) maintain an integer `version` column starting at 1. Updates enforce:
```sql
UPDATE app.properties SET ..., version = version + 1 WHERE id = $id AND version = $expectedVersion;
```
If 0 rows are updated, the service raises a `409 Conflict` rather than silently overwriting concurrent edits.

### Privacy by Construction
Full street addresses, owner phone numbers, and verification documents are isolated into separate tables (`app.property_addresses`, `app.verification_documents`). Public property queries join only the public locality and masked coordinates, preventing accidental data leaks in standard DTO projections.
