# Plan 2 — Legacy Field Mapping Specification

**Audited Commit**: `0bd9854`  
**Rule**: No legacy field discarded silently. Every property, user, verification, callback, enquiry, viewing, report, and notification field is accounted for in target relational tables, typed DTO projections, or explicit privacy/security policies.

---

## 1. Property Entity (`Property` in `src/types/index.ts`)

| Legacy JSON Field | Target Relational Column | Target Table | Type & Constraints | DTO / API Handling & Notes |
|---|---|---|---|---|
| `id` | `legacy_id` + `id` (UUID) | `app.property_id_aliases` & `app.properties` | UUID (PK) & TEXT (Alias) | Preserves `prop-jpr-*` and `VSG-JPR-*` as lookup aliases. New canonical PK is UUID. |
| `title` | `title` | `app.properties` | `VARCHAR(255) NOT NULL` | Main listing headline. |
| `description` | `description` | `app.properties` | `TEXT NOT NULL DEFAULT ''` | Full text description. |
| `propertyType` | `property_type` | `app.property_details` | `VARCHAR(50) NOT NULL` | Single Room, Studio, Apartment, Villa, etc. |
| `bhk` | `bhk` | `app.property_details` | `SMALLINT NOT NULL CHECK (bhk >= 0)` | 0 = Studio / 1RK, 1..10. |
| `bhkLabel` | Derived in DTO | *Derived* | — | Computed: `bhk === 0 ? "1 RK / Studio" : \`${bhk} BHK\``. |
| `bathrooms` | `bathrooms` | `app.property_details` | `SMALLINT NOT NULL CHECK (bathrooms >= 1)` | Number of bathrooms. |
| `balconies` | `balconies` | `app.property_details` | `SMALLINT NULL CHECK (balconies >= 0)` | Optional balcony count. |
| `carpetArea` | `carpet_area` | `app.property_details` | `NUMERIC(10,2) NOT NULL` | Carpet area measurement. |
| `areaUnit` | `area_unit` | `app.property_details` | `VARCHAR(10) NOT NULL DEFAULT 'sqft'` | sqft, sqyd, sqm, acre. |
| `superArea` | `super_area` | `app.property_details` | `NUMERIC(10,2) NULL` | Optional super built-up area. |
| `floor` | `floor` | `app.property_details` | `SMALLINT NOT NULL` | Floor number (0 = Ground, -1 = Basement). |
| `floorLabel` | Derived in DTO | *Derived* | — | Computed via `src/lib/property-floors.ts` (e.g. "15th", "Ground"). |
| `totalFloors` | `total_floors` | `app.property_details` | `SMALLINT NOT NULL CHECK (total_floors >= 1)` | Building height in floors. |
| `facing` | `facing` | `app.property_details` | `VARCHAR(20) NULL` | Direction facing (North, East, etc.). |
| `address` | `full_address` | `app.property_addresses` | `TEXT NOT NULL` | **Private**: Only returned to listing owner, accepted viewing/enquiry, or staff. |
| `locality` | `locality_id` | `app.property_addresses` | `UUID NOT NULL REFERENCES app.localities` | Foreign key to validated Jaipur locality. |
| `city` | `city_id` | `app.property_addresses` | `UUID NOT NULL REFERENCES app.cities` | FK to city (Jaipur). |
| `pincode` | `pincode` | `app.property_addresses` | `VARCHAR(6) NOT NULL` | 6-digit Jaipur pincode (302001..302039). |
| `state` | `state` | `app.property_addresses` | `VARCHAR(50) NOT NULL DEFAULT 'Rajasthan'` | State. |
| `landmark` | `landmark` | `app.property_addresses` | `VARCHAR(255) NULL` | Real landmark (letters/numbers/punctuation). |
| `lat` | `latitude` | `app.property_addresses` | `NUMERIC(10,7) NULL` | Latitude coordinate. |
| `lng` | `longitude` | `app.property_addresses` | `NUMERIC(10,7) NULL` | Longitude coordinate. |
| `rent` | `rent` | `app.property_terms` | `NUMERIC(12,2) NOT NULL CHECK (rent > 0)` | Monthly rent in INR. |
| `deposit` | `deposit_type` | `app.property_terms` | `VARCHAR(50) NOT NULL` | "No deposit", "1 Month", "Custom". |
| `depositAmount` | `deposit_amount` | `app.property_terms` | `NUMERIC(12,2) NULL` | Exact deposit amount if custom. |
| `maintenanceCharges` | `maintenance_type` & `maintenance_amount` | `app.property_terms` | `VARCHAR(50)`, `NUMERIC(10,2)` | Included in rent / fixed amount. |
| `waterCharges` | `water_type` | `app.property_terms` | `VARCHAR(100) NULL` | Water billing policy. |
| `waterFixed` | `water_fixed_amount` | `app.property_terms` | `NUMERIC(10,2) NULL` | Water fixed ₹/month. |
| `electricityCharges` | `electricity_type` | `app.property_terms` | `VARCHAR(100) NULL` | Sub-meter / JVVNL bill / Included. |
| `electricityRate` | `electricity_rate` | `app.property_terms` | `NUMERIC(8,2) NULL` | Rate per unit when sub-meter. |
| `electricityFixed` | `electricity_fixed_amount` | `app.property_terms` | `NUMERIC(10,2) NULL` | Fixed electricity charge. |
| `negotiable` | `negotiable` | `app.property_terms` | `BOOLEAN NOT NULL DEFAULT FALSE` | Rent negotiation allowed. |
| `furnishing` | `furnishing` | `app.property_details` | `VARCHAR(30) NOT NULL` | Furnished, Semi-Furnished, Unfurnished. |
| `amenities` | `app.property_amenities` | `app.property_amenities` | Normalized join table `(property_id, amenity_id)` | List of checked amenities (Lift, Parking, etc.). |
| `parking` | `parking` | `app.property_details` | `VARCHAR(30) NOT NULL` | Car, Bike, Car + bike, None. |
| `preferredTenants` | `preferred_tenants` | `app.property_terms` | `VARCHAR(100) NOT NULL` | Family, Bachelors, Any. |
| `availableFrom` | `available_from` | `app.property_terms` | `DATE NOT NULL` | Formatted as `YYYY-MM-DD`, displayed as `13 Nov 2026`. |
| `ageOfPropertyYears` | `age_of_property_years` | `app.property_details` | `SMALLINT NULL` | Age in years. |
| `images` | `app.property_media` & `app.media_assets` | `app.property_media` | Composite PK `(property_id, asset_id)` with deferred unique `sort_order` | Ordered media array. |
| `videoUrl` | `video_url` | `app.media_assets` | `VARCHAR(500) NULL` | Optional Cloudinary/local video tour. |
| `videoPoster` | `video_poster` | `app.media_assets` | `VARCHAR(500) NULL` | Video preview thumbnail. |
| `videoDuration` | `video_duration` | `app.media_assets` | `INTEGER NULL` | Video duration in seconds (<= 120s). |
| `verification` | `app.verification_documents` | `app.verification_documents` | Private table with owner & staff access only | Contains `identityDoc`, `ownershipDoc`, skip reasons. |
| `landlordId` | `landlord_id` | `app.properties` | `UUID NOT NULL REFERENCES app.users(id)` | Property owner foreign key. |
| `landlordName` | Joined from `app.users` | `app.users.name` | `VARCHAR(150)` | Authoritative from user record; snapshot for historical listings. |
| `landlordPhone` | Joined from `app.users` | `app.users.phone` | `VARCHAR(20)` | **Private**: Protected by privacy filter. |
| `landlordEmail` | Joined from `app.users` | `app.users.email` | `VARCHAR(255)` | Authoritative from user record. |
| `landlordVerified` | `landlord_verified` | `app.properties` | `BOOLEAN NOT NULL DEFAULT FALSE` | Server-authoritative landlord verification status. |
| `isOwner` | `is_owner` | `app.properties` | `BOOLEAN NOT NULL DEFAULT TRUE` | True = direct owner, false = authorized agent. |
| `status` | `status` | `app.properties` | `VARCHAR(20) NOT NULL` | `pending`, `approved`, `rejected`, `inactive`, `rented`, `suspended`. |
| `verifiedProperty` | `verified_property` | `app.properties` | `BOOLEAN NOT NULL DEFAULT FALSE` | Admin inspection verified flag. |
| `featured` | `featured` | `app.properties` | `BOOLEAN NOT NULL DEFAULT FALSE` | Promoted listing flag. |
| `rejectionReason` | `rejection_reason` | `app.properties` | `TEXT NULL` | Moderation rejection feedback. |
| `rejectionReasonCode` | `rejection_reason_code` | `app.properties` | `VARCHAR(50) NULL` | Machine code: `incorrect_details`, `fake_duplicate`, etc. |
| `moderatedAt` | `moderated_at` | `app.properties` | `TIMESTAMPTZ NULL` | Moderation action timestamp. |
| `moderatedBy` | `moderated_by` | `app.properties` | `UUID NULL REFERENCES app.users(id)` | Moderator user ID. |
| `suspension` | `app.property_suspensions` | `app.property_suspensions` | One-to-many / current active record | Stores reasonCode, description, from, until, restoreStatus. |
| `auditHistory` | `app.property_status_history` | `app.property_status_history` | Append-only history table | Moderation timeline events. |
| `contactHoursStart` | `contact_hours_start` | `app.property_terms` | `TIME NULL` | e.g. `09:00`. |
| `contactHoursEnd` | `contact_hours_end` | `app.property_terms` | `TIME NULL` | e.g. `20:30` (must be > start). |
| `contactDays` | `contact_days` | `app.property_terms` | `VARCHAR(100) NULL` | e.g. `Mon,Wed,Thu` or `Every day`. |
| `views` | `views_count` | `app.properties` | `INTEGER NOT NULL DEFAULT 0` | Counter incremented via atomic DB RPC. |
| `enquiriesCount` | `enquiries_count` | `app.properties` | `INTEGER NOT NULL DEFAULT 0` | Aggregate counter. |
| `rating` | `rating` | `app.properties` | `NUMERIC(3,2) NOT NULL DEFAULT 0.00` | Review rating (0.00 to 5.00). |
| `reviewsCount` | `reviews_count` | `app.properties` | `INTEGER NOT NULL DEFAULT 0` | Number of reviews. |
| `createdAt` | `created_at` | `app.properties` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Record creation timestamp. |
| `updatedAt` | `updated_at` | `app.properties` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Record last updated. |
| `version` | `version` | `app.properties` | `INTEGER NOT NULL DEFAULT 1` | Optimistic concurrency control version. |

---

## 2. User Entity (`User` in `src/types/index.ts`)

| Legacy JSON Field | Target Relational Column | Target Table | Type & Constraints | Security & Privacy Handling |
|---|---|---|---|---|
| `id` | `id` | `app.users` | UUID (PK) | Deterministic UUID mapped from legacy `usr-*` ID. |
| `name` | `name` | `app.users` | `VARCHAR(150) NOT NULL` | User full name. |
| `email` | `email` | `app.users` | `VARCHAR(255) NULL` | Normalized lowercase email. Empty string imported as NULL. |
| `phone` | `phone` | `app.users` | `VARCHAR(20) NOT NULL` | Normalized E.164 phone (`+91XXXXXXXXXX`). |
| `role` | `app.user_roles` | `app.user_roles` | Join table `(user_id, role)` | Explicit roles: `customer`, `landlord`, `broker`, `admin`. |
| `adminStaffRole` | `admin_staff_role` | `app.user_roles` | `VARCHAR(50) NULL` | `super_admin`, `verification_staff`, `support_staff`. |
| `adminTitle` | `admin_title` | `app.users` | `VARCHAR(100) NULL` | Display title (e.g. "Super Admin"). |
| `adminPassword` | **EXCLUDED** | *None* | — | **NEVER stored in plaintext/database**. Handled by Supabase Auth / secure hash. |
| `adminPin` | **EXCLUDED** | *None* | — | Replaced by Supabase Auth TOTP MFA & signed staff tokens. |
| `kycStatus` | `kyc_status` | `app.users` | `VARCHAR(20) NOT NULL DEFAULT 'pending'` | `verified`, `submitted`, `pending`, `unverified`, `rejected`. |
| `accountStatus` | `account_status` | `app.users` | `VARCHAR(20) NOT NULL DEFAULT 'active'` | `active`, `suspended`. |
| `phoneVerified` | `phone_verified` | `app.users` | `BOOLEAN NOT NULL DEFAULT FALSE` | Provenance-checked. Defaults to false. |
| `identityVerified` | `identity_verified` | `app.users` | `BOOLEAN NOT NULL DEFAULT FALSE` | Government ID verification status. |
| `propertyVerified` | `property_verified` | `app.users` | `BOOLEAN NOT NULL DEFAULT FALSE` | Address proof verification status. |
| `vassgoVerified` | `vassgo_verified` | `app.users` | `BOOLEAN NOT NULL DEFAULT FALSE` | On-ground highest tier. |
| `tenantPreferences` | `app.tenant_preferences` | `app.tenant_preferences` | 1-to-1 table `(user_id PK)` | Localities, budget, BHK, moveInDate, occupantType. |
| `createdAt` | `created_at` | `app.users` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | User registration date. |
| `updatedAt` | `updated_at` | `app.users` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | User last profile update. |

---

## 3. Other Core Collections

- **`listingDrafts`**: Mapped to `app.listing_drafts(id, user_id, step, form_data JSONB, version, updated_at, expires_at)`.
- **`enquiries`**: Mapped to `app.enquiries(id, property_id, landlord_id, sender_id, sender_name, sender_phone, sender_email, message, status, created_at)`.
- **`viewings`**: Mapped to `app.viewings(id, property_id, landlord_id, tenant_id, tenant_name, tenant_phone, preferred_date, preferred_time_slot, status, created_at)`.
- **`favorites`**: Mapped to `app.favorites(user_id, property_id, created_at)` with composite PK `(user_id, property_id)`.
- **`notifications`**: Mapped to `app.notifications(id, user_id, title, message, type, link_url, is_read, created_at)`.
- **`callbackRequests`**: Mapped to `app.callback_requests(id, request_code, user_id, customer_name, mobile, call_time, status, tries_count, notes JSONB, created_at)`.
- **`reports`**: Mapped to `app.property_reports(id, property_id, reporter_name, reporter_phone, reason_category, details, status, admin_notes, created_at)`.
- **`documentAccessLogs`**: Mapped to `app.document_access_logs(id, document_id, accessed_by, accessor_role, accessor_name, action, ip_address, accessed_at)`.
- **`deletedListings`**: Mapped to `app.audit_events(id, entity_type, entity_id, actor, action, payload JSONB, created_at)` preserving tombstones.
