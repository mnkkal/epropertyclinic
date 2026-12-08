-- Migration 000002: Core relational tables for Vassgo Application (app schema)

-- 1. Cities & Localities
CREATE TABLE IF NOT EXISTS app.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  state VARCHAR(100) NOT NULL DEFAULT 'Rajasthan',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app.localities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES app.cities(id) ON DELETE RESTRICT,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(150) NOT NULL,
  pincodes TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_locality_city_slug UNIQUE (city_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_localities_city ON app.localities(city_id);

-- 2. Users & Roles
CREATE TABLE IF NOT EXISTS app.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id VARCHAR(50) UNIQUE,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(20) NOT NULL,
  account_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended')),
  kyc_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('verified', 'submitted', 'pending', 'unverified', 'rejected')),
  admin_title VARCHAR(100),
  member_since VARCHAR(50) DEFAULT 'Jan 2026',
  response_time VARCHAR(100) DEFAULT 'Usually replies in 15 mins',
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  property_verified BOOLEAN NOT NULL DEFAULT FALSE,
  vassgo_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_landlord BOOLEAN NOT NULL DEFAULT FALSE,
  is_lifetime_free BOOLEAN NOT NULL DEFAULT FALSE,
  version INT NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON app.users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON app.users(email);

CREATE TABLE IF NOT EXISTS app.user_roles (
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  role VARCHAR(30) NOT NULL CHECK (role IN ('customer', 'landlord', 'broker', 'admin')),
  admin_staff_role VARCHAR(50) CHECK (admin_staff_role IN ('super_admin', 'verification_staff', 'support_staff')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS app.tenant_preferences (
  user_id UUID PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
  preferred_localities TEXT[] NOT NULL DEFAULT '{}',
  min_budget NUMERIC(12,2) NOT NULL DEFAULT 0,
  max_budget NUMERIC(12,2) NOT NULL DEFAULT 1000000,
  property_types TEXT[] NOT NULL DEFAULT '{}',
  bhk_options TEXT[] NOT NULL DEFAULT '{}',
  move_in_date DATE,
  occupant_type VARCHAR(30) DEFAULT 'any',
  family_size SMALLINT,
  food_preference VARCHAR(30) DEFAULT 'no_preference',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Media Assets & Storage Locations
CREATE TABLE IF NOT EXISTS app.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  purpose VARCHAR(50) NOT NULL CHECK (purpose IN ('property_photo', 'property_video', 'identity_proof', 'address_proof', 'authorisation_doc', 'avatar')),
  visibility VARCHAR(20) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  filename VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255),
  mime_type VARCHAR(100) NOT NULL,
  byte_size BIGINT NOT NULL,
  checksum_sha256 VARCHAR(64),
  width INT,
  height INT,
  duration_seconds INT,
  lifecycle_state VARCHAR(20) NOT NULL DEFAULT 'ready' CHECK (lifecycle_state IN ('pending', 'processing', 'ready', 'failed', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_assets_owner ON app.media_assets(owner_id);

CREATE TABLE IF NOT EXISTS app.asset_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES app.media_assets(id) ON DELETE CASCADE,
  provider VARCHAR(30) NOT NULL CHECK (provider IN ('local', 'cloudinary', 'supabase_storage', 's3')),
  bucket VARCHAR(100),
  storage_key TEXT,
  public_id TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_locations_asset ON app.asset_locations(asset_id);

-- 4. Properties & Core Listing Relations
CREATE TABLE IF NOT EXISTS app.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code VARCHAR(50) NOT NULL UNIQUE,
  slug VARCHAR(255) NOT NULL UNIQUE,
  landlord_id UUID NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'inactive', 'rented', 'suspended')),
  is_owner BOOLEAN NOT NULL DEFAULT TRUE,
  landlord_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_property BOOLEAN NOT NULL DEFAULT FALSE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  rejection_reason TEXT,
  rejection_reason_code VARCHAR(50),
  views_count INT NOT NULL DEFAULT 0,
  enquiries_count INT NOT NULL DEFAULT 0,
  reviews_count INT NOT NULL DEFAULT 0,
  rating NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  last_availability_confirmed_at TIMESTAMPTZ,
  inquiries_paused BOOLEAN NOT NULL DEFAULT FALSE,
  inquiries_paused_reason VARCHAR(255),
  moderated_by UUID REFERENCES app.users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  version INT NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_landlord ON app.properties(landlord_id);
CREATE INDEX IF NOT EXISTS idx_properties_status ON app.properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_slug ON app.properties(slug);

CREATE TABLE IF NOT EXISTS app.property_id_aliases (
  legacy_id VARCHAR(600) NOT NULL,
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  source VARCHAR(50) NOT NULL DEFAULT 'legacy_json',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (legacy_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_aliases_legacy ON app.property_id_aliases(legacy_id);

CREATE TABLE IF NOT EXISTS app.property_addresses (
  property_id UUID PRIMARY KEY REFERENCES app.properties(id) ON DELETE CASCADE,
  full_address TEXT NOT NULL,
  city_id UUID NOT NULL REFERENCES app.cities(id),
  locality_id UUID NOT NULL REFERENCES app.localities(id),
  pincode VARCHAR(6) NOT NULL,
  state VARCHAR(50) NOT NULL DEFAULT 'Rajasthan',
  landmark VARCHAR(255),
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_addresses_locality ON app.property_addresses(locality_id);
CREATE INDEX IF NOT EXISTS idx_addresses_pincode ON app.property_addresses(pincode);

CREATE TABLE IF NOT EXISTS app.property_details (
  property_id UUID PRIMARY KEY REFERENCES app.properties(id) ON DELETE CASCADE,
  property_type VARCHAR(50) NOT NULL,
  bhk SMALLINT NOT NULL CHECK (bhk >= 0),
  bathrooms SMALLINT NOT NULL CHECK (bathrooms >= 1),
  balconies SMALLINT CHECK (balconies >= 0),
  carpet_area NUMERIC(10,2) NOT NULL,
  area_unit VARCHAR(10) NOT NULL DEFAULT 'sqft',
  super_area NUMERIC(10,2),
  floor SMALLINT NOT NULL,
  total_floors SMALLINT NOT NULL CHECK (total_floors >= 1),
  facing VARCHAR(20),
  furnishing VARCHAR(30) NOT NULL,
  parking VARCHAR(30) NOT NULL,
  age_of_property_years SMALLINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app.property_terms (
  property_id UUID PRIMARY KEY REFERENCES app.properties(id) ON DELETE CASCADE,
  rent NUMERIC(12,2) NOT NULL CHECK (rent > 0),
  deposit_type VARCHAR(50) NOT NULL,
  deposit_amount NUMERIC(12,2),
  maintenance_type VARCHAR(50) NOT NULL DEFAULT 'Included in rent',
  maintenance_amount NUMERIC(10,2),
  water_type VARCHAR(100),
  water_fixed_amount NUMERIC(10,2),
  electricity_type VARCHAR(100),
  electricity_rate NUMERIC(8,2),
  electricity_fixed_amount NUMERIC(10,2),
  negotiable BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_tenants VARCHAR(100) NOT NULL DEFAULT 'Any',
  available_from DATE NOT NULL,
  contact_hours_start TIME,
  contact_hours_end TIME,
  contact_days VARCHAR(100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Amenities
CREATE TABLE IF NOT EXISTS app.amenities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  icon VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS app.property_amenities (
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  amenity_id UUID NOT NULL REFERENCES app.amenities(id) ON DELETE CASCADE,
  PRIMARY KEY (property_id, amenity_id)
);

-- 5. Property Media with Deferrable Order Constraint (Section 11)
CREATE TABLE IF NOT EXISTS app.property_media (
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES app.media_assets(id) ON DELETE CASCADE,
  sort_order SMALLINT NOT NULL CHECK (sort_order >= 0),
  room_label VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (property_id, asset_id),
  CONSTRAINT property_media_order_uq UNIQUE (property_id, sort_order) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_property_media_property ON app.property_media(property_id);

CREATE TABLE IF NOT EXISTS app.property_cover_media (
  property_id UUID PRIMARY KEY REFERENCES app.properties(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (property_id, asset_id) REFERENCES app.property_media(property_id, asset_id) ON DELETE CASCADE
);

-- 6. Private Verification Documents
CREATE TABLE IF NOT EXISTS app.verification_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  property_id UUID REFERENCES app.properties(id) ON DELETE CASCADE,
  asset_id UUID REFERENCES app.media_assets(id) ON DELETE SET NULL,
  legacy_handle VARCHAR(100) UNIQUE,
  doc_type VARCHAR(50) NOT NULL, -- 'aadhaar', 'sale_deed', 'electricity_bill', etc.
  doc_other_name VARCHAR(150),
  attachment_role VARCHAR(50) NOT NULL, -- 'identity_doc', 'ownership_doc', 'authorisation_doc'
  skip_reason VARCHAR(100),
  skip_reason_other TEXT,
  family_member_owned BOOLEAN NOT NULL DEFAULT FALSE,
  review_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES app.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_owner ON app.verification_documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_verification_property ON app.verification_documents(property_id);

CREATE TABLE IF NOT EXISTS app.document_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES app.verification_documents(id) ON DELETE SET NULL,
  document_handle VARCHAR(100),
  accessed_by UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  accessor_role VARCHAR(50) NOT NULL,
  accessor_name VARCHAR(150) NOT NULL,
  action VARCHAR(20) NOT NULL CHECK (action IN ('view', 'delete')),
  ip_address VARCHAR(45),
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Listing Drafts
CREATE TABLE IF NOT EXISTS app.listing_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES app.users(id) ON DELETE CASCADE,
  step SMALLINT NOT NULL DEFAULT 1,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

-- 8. Moderation Timeline & Suspensions
CREATE TABLE IF NOT EXISTS app.property_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  actor UUID REFERENCES app.users(id) ON DELETE SET NULL,
  actor_name VARCHAR(150) NOT NULL,
  from_status VARCHAR(20),
  to_status VARCHAR(20) NOT NULL,
  reason_code VARCHAR(50),
  reason_label VARCHAR(100),
  description TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_property ON app.property_status_history(property_id);

CREATE TABLE IF NOT EXISTS app.property_suspensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  reason_code VARCHAR(50) NOT NULL,
  reason_label VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  from_date TIMESTAMPTZ NOT NULL,
  until_date TIMESTAMPTZ,
  restore_status VARCHAR(20) NOT NULL,
  preset_id VARCHAR(50),
  suspended_by UUID REFERENCES app.users(id) ON DELETE SET NULL,
  suspended_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9. Enquiries, Viewings & Favorites
CREATE TABLE IF NOT EXISTS app.enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  sender_name VARCHAR(150) NOT NULL,
  sender_phone VARCHAR(20) NOT NULL,
  sender_email VARCHAR(255),
  message TEXT NOT NULL,
  preferred_move_in_date DATE,
  tenants_count SMALLINT,
  status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enquiries_landlord ON app.enquiries(landlord_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_sender ON app.enquiries(sender_id);

CREATE TABLE IF NOT EXISTS app.viewings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  tenant_name VARCHAR(150) NOT NULL,
  tenant_phone VARCHAR(20) NOT NULL,
  tenant_email VARCHAR(255),
  preferred_date DATE NOT NULL,
  preferred_time_slot VARCHAR(20) NOT NULL CHECK (preferred_time_slot IN ('morning', 'afternoon', 'evening')),
  number_of_visitors SMALLINT NOT NULL DEFAULT 1,
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rescheduled', 'declined', 'completed')),
  landlord_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_viewings_landlord ON app.viewings(landlord_id);

CREATE TABLE IF NOT EXISTS app.favorites (
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, property_id)
);

-- 10. Notifications & Reports
CREATE TABLE IF NOT EXISTS app.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) NOT NULL,
  link_url VARCHAR(500),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON app.notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS app.property_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES app.properties(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  reporter_name VARCHAR(150) NOT NULL,
  reporter_phone VARCHAR(20) NOT NULL,
  reporter_email VARCHAR(255),
  reason_category VARCHAR(50) NOT NULL,
  details TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
  admin_notes TEXT,
  action_taken VARCHAR(50) DEFAULT 'none',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 11. Callbacks
CREATE TABLE IF NOT EXISTS app.callback_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code VARCHAR(20) NOT NULL UNIQUE,
  user_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  customer_name VARCHAR(150),
  logged_in BOOLEAN NOT NULL DEFAULT FALSE,
  user_role_label VARCHAR(50),
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(255),
  asked_from VARCHAR(100) NOT NULL,
  draft_listing_summary VARCHAR(255),
  call_time VARCHAR(50) NOT NULL,
  description TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'handling', 'couldnt_reach', 'done', 'cancelled_by_customer')),
  tries_count SMALLINT NOT NULL DEFAULT 0,
  handled_by UUID REFERENCES app.users(id) ON DELETE SET NULL,
  handling_since TIMESTAMPTZ,
  notes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_callbacks_status ON app.callback_requests(status);
CREATE INDEX IF NOT EXISTS idx_callbacks_mobile ON app.callback_requests(mobile);

CREATE TABLE IF NOT EXISTS app.callback_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  callback_id UUID NOT NULL REFERENCES app.callback_requests(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  staff_name VARCHAR(150),
  action VARCHAR(100) NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Security, Idempotency, Rate Limiting & Auditing
CREATE TABLE IF NOT EXISTS app.request_idempotency (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(50) NOT NULL,
  actor_id VARCHAR(100) NOT NULL,
  idempotency_key VARCHAR(255) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  result_status SMALLINT NOT NULL,
  result_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  CONSTRAINT uq_idempotency UNIQUE (scope, actor_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS app.rate_limit_buckets (
  scope VARCHAR(50) NOT NULL,
  subject_hash VARCHAR(64) NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INT NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (scope, subject_hash, window_start)
);

CREATE TABLE IF NOT EXISTS app.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  actor VARCHAR(150) NOT NULL,
  action VARCHAR(50) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_entity ON app.audit_events(entity_type, entity_id);
