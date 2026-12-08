# Plan 2 — Implementation Inventory & Route Audit

**Audited Commit**: `0bd9854` (Clean working tree on `feature/plan-2-local-implementation`)  
**Scope**: Complete inventory of all existing API routes, server callers, actors, read/write scopes, and target relational tables in `app` and `ops` schemas.

---

## 1. Route & Server Method Inventory

| # | Route / Path | Method | Primary Caller | Authorized Actor | Current Store Action | Target Service & PostgreSQL Table(s) | Phase |
|---|---|---|---|---|---|---|---|
| 1 | `/api/auth` | `GET` | `AuthContext.tsx` | Visitor / User | Reads user session from cookie token, loads from memory/Supabase | `AuthService` -> `app.users`, `app.user_roles` | Phase 3 |
| 2 | `/api/auth` | `POST` | `LoginForm`, `SignupForm` | Visitor (Phone/Email) | Creates OTP challenge, verifies OTP, mints session cookie | `AuthService` (Supabase Auth SSR / local synthetic) | Phase 3 |
| 3 | `/api/auth` | `DELETE` | `Navbar`, `Dashboard` | Authenticated User | Revokes cookie session and token | `AuthService.revokeSession()` | Phase 3 |
| 4 | `/api/admin/auth` | `POST` | `/admin/login` | Admin Staff | Verifies master password & 6-digit PIN, mints HMAC admin token | `AuthService.authenticateAdmin()` -> `app.users`, `app.user_roles` (requires staff role) | Phase 3 |
| 5 | `/api/admin/auth` | `GET` | Admin layout | Admin Staff | Verifies HMAC admin token, returns admin identity | `AuthService.verifyAdminToken()` | Phase 3 |
| 6 | `/api/admin/auth` | `DELETE` | Admin logout button | Admin Staff | Revokes admin token | `AuthService.revokeAdminToken()` | Phase 3 |
| 7 | `/api/properties` | `GET` | Home, Explore, Search | Public (filtered) / Admin | Reads all properties, applies filters, strips private documents for non-owners | `PropertyService.getProperties()` -> `app.properties`, `app.property_addresses`, `app.property_details`, `app.property_terms` | Phase 2/3 |
| 8 | `/api/properties` | `POST` | Listing Wizard Step 6 | Landlord (Auth/Guest) | Validates draft, idempotency check, creates property, clears draft, emits notification | `PropertyService.createProperty()` -> `app.properties`, `app.property_addresses`, `app.property_details`, `app.property_terms`, `app.property_media`, `app.request_idempotency` | Phase 2/3 |
| 9 | `/api/properties/[id]` | `GET` | Property detail page | Public (approved) / Owner / Admin | Fetches single property by ID or alias, projections by role | `PropertyService.getPropertyById()` -> `app.properties` + joined tables + `app.property_id_aliases` | Phase 2/3 |
| 10 | `/api/properties/[id]` | `PUT` | Landlord edit listing | Listing Owner | Updates property details, validates ownership, increments version | `PropertyService.updateProperty()` -> `app.properties` (optimistic version locking) | Phase 3 |
| 11 | `/api/properties/[id]` | `DELETE` | Landlord / Admin | Listing Owner / Super Admin | Soft-deletes or archives property | `PropertyService.deleteProperty()` -> `app.properties.deleted_at` | Phase 3 |
| 12 | `/api/properties/[id]/status` | `PUT` | Admin Moderation Panel | Staff (Moderator/Super Admin) | Approves, rejects, suspends or revokes listing, logs audit event | `ModerationService.moderateProperty()` -> `app.properties.status`, `app.property_status_history`, `app.audit_events` | Phase 3 |
| 13 | `/api/properties/[id]/status` | `DELETE` | Admin Audit Desk | Super Admin | Permanently deletes listing, records tombstone | `ModerationService.permanentlyDeleteProperty()` -> `app.audit_events` (tombstone) | Phase 3 |
| 14 | `/api/properties/[id]/availability` | `POST` | Landlord Home | Listing Owner | Confirms availability date & timestamp | `PropertyService.confirmAvailability()` -> `app.properties` | Phase 3 |
| 15 | `/api/properties/[id]/duplicates` | `GET` | Admin Listing Audit | Staff | Calculates fuzzy duplicate match against Jaipur inventory | `PropertyService.findDuplicates()` -> `app.properties`, `app.property_addresses` | Phase 3 |
| 16 | `/api/listing-draft` | `GET` | Listing Wizard | Landlord | Loads active unfinished draft by user ID | `DraftService.getDraft()` -> `app.listing_drafts` | Phase 3 |
| 17 | `/api/listing-draft` | `PUT` | Listing Wizard auto-save | Landlord | Saves step draft JSON, increments draft version | `DraftService.saveDraft()` -> `app.listing_drafts` (versioned) | Phase 3 |
| 18 | `/api/listing-draft` | `DELETE` | Listing Wizard | Landlord | Clears active draft | `DraftService.clearDraft()` -> `app.listing_drafts` | Phase 3 |
| 19 | `/api/enquiries` | `GET` | Landlord / Tenant Dashboard | Landlord or Sender | Fetches enquiries scoped to landlord or sender | `EnquiryService.getEnquiries()` -> `app.enquiries` | Phase 3 |
| 20 | `/api/enquiries` | `POST` | Property detail modal | Tenant / Guest | Validates message, rate limits, stores enquiry, sends notification | `EnquiryService.createEnquiry()` -> `app.enquiries`, `app.request_idempotency`, `app.notifications` | Phase 3 |
| 21 | `/api/enquiries` | `PATCH` | Landlord Enquiry inbox | Landlord | Updates status (`new`, `contacted`, `closed`) | `EnquiryService.updateStatus()` -> `app.enquiries` | Phase 3 |
| 22 | `/api/viewings` | `GET` | Landlord / Tenant Dashboard | Landlord or Tenant | Fetches viewing requests scoped to user | `ViewingService.getViewings()` -> `app.viewings` | Phase 3 |
| 23 | `/api/viewings` | `POST` | Property detail viewing picker | Tenant / Guest | Schedules viewing, time slot validation, notifications | `ViewingService.createViewing()` -> `app.viewings`, `app.notifications` | Phase 3 |
| 24 | `/api/viewings/[id]` | `PATCH` | Landlord Viewing requests | Landlord | Updates viewing status (`accepted`, `rescheduled`, `declined`, `completed`) | `ViewingService.updateStatus()` -> `app.viewings` | Phase 3 |
| 25 | `/api/favorites` | `GET` | Saved homes page | Authenticated User | Returns favorited property IDs | `FavoriteService.getFavorites()` -> `app.favorites` | Phase 3 |
| 26 | `/api/favorites` | `POST` | Property card heart button | Authenticated User | Adds or removes favorite row idempotently | `FavoriteService.toggleFavorite()` -> `app.favorites` (insert/delete) | Phase 3 |
| 27 | `/api/notifications` | `GET` | Notification Bell drawer | Authenticated User | Returns user-bound notifications | `NotificationService.getNotifications()` -> `app.notifications` | Phase 3 |
| 28 | `/api/notifications` | `PATCH` | Notification Bell drawer | Authenticated User | Marks single or all notifications read | `NotificationService.markRead()` -> `app.notifications` | Phase 3 |
| 29 | `/api/reports` | `GET` | Admin Reports Desk | Staff | Returns listing reports | `ReportService.getReports()` -> `app.property_reports` | Phase 3 |
| 30 | `/api/reports` | `POST` | Report Listing modal | Any visitor / user | Submits report for moderation review | `ReportService.createReport()` -> `app.property_reports`, `app.notifications` | Phase 3 |
| 31 | `/api/reports` | `PATCH` | Admin Reports Desk | Staff | Updates report investigation status / action taken | `ReportService.updateReport()` -> `app.property_reports` | Phase 3 |
| 32 | `/api/callback-requests` | `GET` | Admin Callback Queue / Client | Staff / Guest | Retrieves active queue or client's open request | `CallbackService.getCallbacks()` -> `app.callback_requests` | Phase 3 |
| 33 | `/api/callback-requests` | `POST` | Need Help Widget | Visitor / Landlord | Submits callback request, validates daily quota | `CallbackService.createRequest()` -> `app.callback_requests`, `app.callback_events` | Phase 3 |
| 34 | `/api/callback-requests` | `PATCH` | Admin Desk / Customer | Staff / Request Owner | Claims, updates notes, or cancels callback | `CallbackService.updateRequest()` -> `app.callback_requests`, `app.callback_events` | Phase 3 |
| 35 | `/api/users/profile` | `GET` | User Dashboard | Authenticated User | Returns user profile, active role, personas | `UserService.getUserById()` -> `app.users`, `app.user_roles` | Phase 3 |
| 36 | `/api/users/profile` | `PUT` | Profile Settings | Authenticated User | Updates name, email, avatar, preferences | `UserService.updateProfile()` -> `app.users` | Phase 3 |
| 37 | `/api/users/kyc` | `POST` | KYC Verification Screen | Landlord | Submits KYC identity details and document references | `UserService.submitKyc()` -> `app.users`, `app.verification_documents` | Phase 3 |
| 38 | `/api/verification-documents` | `POST` | Trust Step (Step 5) | Landlord | Creates private verification document reference after upload | `StorageService` -> `app.media_assets`, `app.verification_documents` | Phase 4 |
| 39 | `/api/verification-documents/[id]` | `GET` | Admin KYC / Owner Trust Step | Owner / Staff only | Secure private document retrieval; logs access | `StorageService` -> `app.verification_documents`, `app.document_access_logs` | Phase 4 |
| 40 | `/api/verification-documents/[id]` | `DELETE` | Trust Step file replacement | Document Owner | Deletes document record & underlying storage object | `StorageService.deleteDocument()` -> `app.verification_documents` | Phase 4 |
| 41 | `/api/admin/document-logs` | `GET` | Admin Security Audit Desk | Staff (Super Admin) | Retrieves immutable document access audit log | `AuditService.getDocumentLogs()` -> `app.document_access_logs` | Phase 4 |
| 42 | `/api/admin/stats` | `GET` | Admin Dashboard | Staff | Aggregates property, user, enquiry, report metrics | `StatsService.getAdminStats()` -> SQL aggregations across `app.*` | Phase 3 |
| 43 | `/api/stats/public` | `GET` | Landing Page / Header | Public | Returns verified landlord counter (e.g. 12/200 spots) | `StatsService.getPublicStats()` -> `app.users` count | Phase 3 |
| 44 | `/api/upload` | `POST` | Direct File Fallback | Landlord / User | Validates file size, MIME, uploads to local/storage | `StorageService.upload()` -> `app.media_assets` | Phase 4 |
| 45 | `/api/upload/sign` | `POST` | Direct Cloudinary / Supabase | Landlord | Signs upload parameters with strict constraints | `StorageService.signUploadParams()` -> returns signature | Phase 4 |
| 46 | `/api/db-status` | `GET` | System Health / Admin | Staff / System | Checks database connectivity & migration status | `HealthService.checkStatus()` | Phase 2 |
| 47 | `/sitemap.ts` | Next.js sitemap | Search Engine Crawlers | Public | Emits canonical URLs for approved public listings | `PropertyService.getPublicSitemap()` -> `app.properties` | Phase 3 |
| 48 | `/app/property/[id]/layout.tsx` | Next.js metadata | Browser / Crawlers | Public | Generates dynamic OpenGraph and title tags | `PropertyService.getPropertyMetadata()` -> `app.properties` | Phase 3 |
