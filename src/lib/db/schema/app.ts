import {
  pgSchema,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  smallint,
  numeric,
  timestamp,
  time,
  date,
  jsonb,
  bigint,
  primaryKey,
  foreignKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { PropertyVerification } from '@/types';

export const appSchema = pgSchema('app');

// 1. Cities & Localities
export const cities = appSchema.table('cities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  state: varchar('state', { length: 100 }).notNull().default('Rajasthan'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const localities = appSchema.table(
  'localities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cityId: uuid('city_id').notNull().references(() => cities.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    slug: varchar('slug', { length: 150 }).notNull(),
    pincodes: text('pincodes').array().notNull().default(sql`'{}'::text[]`),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_locality_city_slug').on(table.cityId, table.slug),
    index('idx_localities_city').on(table.cityId),
  ]
);

// 2. Users & Roles
export const users = appSchema.table(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    legacyId: varchar('legacy_id', { length: 50 }).unique(),
    name: varchar('name', { length: 150 }).notNull(),
    email: varchar('email', { length: 255 }),
    phone: varchar('phone', { length: 20 }).notNull().unique(),
    accountStatus: varchar('account_status', { length: 20 }).notNull().default('active'),
    kycStatus: varchar('kyc_status', { length: 20 }).notNull().default('pending'),
    adminTitle: varchar('admin_title', { length: 100 }),
    memberSince: varchar('member_since', { length: 50 }).default('Jan 2026'),
    responseTime: varchar('response_time', { length: 100 }).default('Usually replies in 15 mins'),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    identityVerified: boolean('identity_verified').notNull().default(false),
    propertyVerified: boolean('property_verified').notNull().default(false),
    pcVerified: boolean('vassgo_verified').notNull().default(false),
    verifiedLandlord: boolean('verified_landlord').notNull().default(false),
    isLifetimeFree: boolean('is_lifetime_free').notNull().default(false),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_users_phone').on(table.phone),
    index('idx_users_email').on(table.email),
  ]
);

export const userRoles = appSchema.table(
  'user_roles',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 30 }).notNull(),
    adminStaffRole: varchar('admin_staff_role', { length: 50 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.role] }),
  ]
);

export const tenantPreferences = appSchema.table('tenant_preferences', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  preferredLocalities: text('preferred_localities').array().notNull().default(sql`'{}'::text[]`),
  minBudget: numeric('min_budget', { precision: 12, scale: 2 }).notNull().default('0'),
  maxBudget: numeric('max_budget', { precision: 12, scale: 2 }).notNull().default('1000000'),
  propertyTypes: text('property_types').array().notNull().default(sql`'{}'::text[]`),
  bhkOptions: text('bhk_options').array().notNull().default(sql`'{}'::text[]`),
  moveInDate: date('move_in_date'),
  occupantType: varchar('occupant_type', { length: 30 }).default('any'),
  familySize: smallint('family_size'),
  foodPreference: varchar('food_preference', { length: 30 }).default('no_preference'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. Media Assets & Storage Locations
export const mediaAssets = appSchema.table(
  'media_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    purpose: varchar('purpose', { length: 50 }).notNull(),
    visibility: varchar('visibility', { length: 20 }).notNull().default('public'),
    filename: varchar('filename', { length: 255 }).notNull(),
    originalFilename: varchar('original_filename', { length: 255 }),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    checksumSha256: varchar('checksum_sha256', { length: 64 }),
    width: integer('width'),
    height: integer('height'),
    durationSeconds: integer('duration_seconds'),
    lifecycleState: varchar('lifecycle_state', { length: 20 }).notNull().default('ready'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_media_assets_owner').on(table.ownerId),
  ]
);

export const assetLocations = appSchema.table(
  'asset_locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 30 }).notNull(),
    bucket: varchar('bucket', { length: 100 }),
    storageKey: text('storage_key'),
    publicId: text('public_id'),
    isPrimary: boolean('is_primary').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_asset_locations_asset').on(table.assetId),
  ]
);

// 4. Properties & Core Listing Relations
export const properties = appSchema.table(
  'properties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingCode: varchar('listing_code', { length: 50 }).notNull().unique(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    landlordId: uuid('landlord_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description').notNull().default(''),
    verification: jsonb('verification').$type<PropertyVerification>(),
    videoUrl: text('video_url'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    isOwner: boolean('is_owner').notNull().default(true),
    landlordVerified: boolean('landlord_verified').notNull().default(false),
    verifiedProperty: boolean('verified_property').notNull().default(false),
    featured: boolean('featured').notNull().default(false),
    rejectionReason: text('rejection_reason'),
    rejectionReasonCode: varchar('rejection_reason_code', { length: 50 }),
    viewsCount: integer('views_count').notNull().default(0),
    enquiriesCount: integer('enquiries_count').notNull().default(0),
    reviewsCount: integer('reviews_count').notNull().default(0),
    rating: numeric('rating', { precision: 3, scale: 2 }).notNull().default('0.00'),
    isAvailable: boolean('is_available').notNull().default(true),
    lastAvailabilityConfirmedAt: timestamp('last_availability_confirmed_at', { withTimezone: true }),
    inquiriesPaused: boolean('inquiries_paused').notNull().default(false),
    inquiriesPausedReason: varchar('inquiries_paused_reason', { length: 255 }),
    moderatedBy: uuid('moderated_by').references(() => users.id, { onDelete: 'set null' }),
    moderatedAt: timestamp('moderated_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_properties_landlord').on(table.landlordId),
    index('idx_properties_status').on(table.status),
    index('idx_properties_slug').on(table.slug),
  ]
);

export const propertyIdAliases = appSchema.table(
  'property_id_aliases',
  {
    legacyId: varchar('legacy_id', { length: 600 }).notNull(),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    source: varchar('source', { length: 50 }).notNull().default('legacy_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.legacyId, table.propertyId] }),
    index('idx_aliases_legacy').on(table.legacyId),
  ]
);

export const propertyAddresses = appSchema.table(
  'property_addresses',
  {
    propertyId: uuid('property_id').primaryKey().references(() => properties.id, { onDelete: 'cascade' }),
    fullAddress: text('full_address').notNull(),
    cityId: uuid('city_id').notNull().references(() => cities.id),
    localityId: uuid('locality_id').notNull().references(() => localities.id),
    pincode: varchar('pincode', { length: 6 }).notNull(),
    state: varchar('state', { length: 50 }).notNull().default('Rajasthan'),
    landmark: varchar('landmark', { length: 255 }),
    latitude: numeric('latitude', { precision: 10, scale: 7 }),
    longitude: numeric('longitude', { precision: 10, scale: 7 }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_addresses_locality').on(table.localityId),
    index('idx_addresses_pincode').on(table.pincode),
  ]
);

export const propertyDetails = appSchema.table('property_details', {
  propertyId: uuid('property_id').primaryKey().references(() => properties.id, { onDelete: 'cascade' }),
  propertyType: varchar('property_type', { length: 50 }).notNull(),
  bhk: smallint('bhk').notNull(),
  bathrooms: smallint('bathrooms').notNull(),
  balconies: smallint('balconies'),
  carpetArea: numeric('carpet_area', { precision: 10, scale: 2 }).notNull(),
  areaUnit: varchar('area_unit', { length: 10 }).notNull().default('sqft'),
  superArea: numeric('super_area', { precision: 10, scale: 2 }),
  floor: smallint('floor').notNull(),
  totalFloors: smallint('total_floors').notNull(),
  facing: varchar('facing', { length: 20 }),
  furnishing: varchar('furnishing', { length: 30 }).notNull(),
  parking: varchar('parking', { length: 30 }).notNull(),
  ageOfPropertyYears: smallint('age_of_property_years'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const propertyTerms = appSchema.table('property_terms', {
  propertyId: uuid('property_id').primaryKey().references(() => properties.id, { onDelete: 'cascade' }),
  rent: numeric('rent', { precision: 12, scale: 2 }).notNull(),
  depositType: varchar('deposit_type', { length: 50 }).notNull(),
  depositAmount: numeric('deposit_amount', { precision: 12, scale: 2 }),
  maintenanceType: varchar('maintenance_type', { length: 50 }).notNull().default('Included in rent'),
  maintenanceAmount: numeric('maintenance_amount', { precision: 10, scale: 2 }),
  waterType: varchar('water_type', { length: 100 }),
  waterFixedAmount: numeric('water_fixed_amount', { precision: 10, scale: 2 }),
  electricityType: varchar('electricity_type', { length: 100 }),
  electricityRate: numeric('electricity_rate', { precision: 8, scale: 2 }),
  electricityFixedAmount: numeric('electricity_fixed_amount', { precision: 10, scale: 2 }),
  negotiable: boolean('negotiable').notNull().default(false),
  preferredTenants: varchar('preferred_tenants', { length: 100 }).notNull().default('Any'),
  availableFrom: date('available_from').notNull(),
  contactHoursStart: time('contact_hours_start'),
  contactHoursEnd: time('contact_hours_end'),
  contactDays: varchar('contact_days', { length: 100 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Amenities
export const amenities = appSchema.table('amenities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  icon: varchar('icon', { length: 50 }),
});

export const propertyAmenities = appSchema.table(
  'property_amenities',
  {
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    amenityId: uuid('amenity_id').notNull().references(() => amenities.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.propertyId, table.amenityId] }),
  ]
);

// 5. Property Media with Deferrable Order Constraint (Section 11)
export const propertyMedia = appSchema.table(
  'property_media',
  {
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').notNull().references(() => mediaAssets.id, { onDelete: 'cascade' }),
    sortOrder: smallint('sort_order').notNull(),
    roomLabel: varchar('room_label', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.propertyId, table.assetId] }),
    index('idx_property_media_property').on(table.propertyId),
  ]
);

export const propertyCoverMedia = appSchema.table(
  'property_cover_media',
  {
    propertyId: uuid('property_id').primaryKey().references(() => properties.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.propertyId, table.assetId],
      foreignColumns: [propertyMedia.propertyId, propertyMedia.assetId],
    }).onDelete('cascade'),
  ]
);

// 6. Private Verification Documents
export const verificationDocuments = appSchema.table(
  'verification_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').references(() => properties.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    legacyHandle: varchar('legacy_handle', { length: 100 }).unique(),
    docType: varchar('doc_type', { length: 50 }).notNull(),
    docOtherName: varchar('doc_other_name', { length: 150 }),
    attachmentRole: varchar('attachment_role', { length: 50 }).notNull(),
    skipReason: varchar('skip_reason', { length: 100 }),
    skipReasonOther: text('skip_reason_other'),
    familyMemberOwned: boolean('family_member_owned').notNull().default(false),
    reviewStatus: varchar('review_status', { length: 20 }).notNull().default('pending'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_verification_owner').on(table.ownerId),
    index('idx_verification_property').on(table.propertyId),
  ]
);

export const documentAccessLogs = appSchema.table('document_access_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').references(() => verificationDocuments.id, { onDelete: 'set null' }),
  documentHandle: varchar('document_handle', { length: 100 }),
  accessedBy: uuid('accessed_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  accessorRole: varchar('accessor_role', { length: 50 }).notNull(),
  accessorName: varchar('accessor_name', { length: 150 }).notNull(),
  action: varchar('action', { length: 20 }).notNull(),
  ipAddress: varchar('ip_address', { length: 45 }),
  accessedAt: timestamp('accessed_at', { withTimezone: true }).notNull().defaultNow(),
});

// 7. Listing Drafts
export const listingDrafts = appSchema.table('listing_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  step: smallint('step').notNull().default(1),
  formData: jsonb('form_data').notNull().default(sql`'{}'::jsonb`),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull().default(sql`(NOW() + INTERVAL '30 days')`),
});

// 8. Moderation Timeline & Suspensions
export const propertyStatusHistory = appSchema.table(
  'property_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    actor: uuid('actor').references(() => users.id, { onDelete: 'set null' }),
    actorName: varchar('actor_name', { length: 150 }).notNull(),
    fromStatus: varchar('from_status', { length: 20 }),
    toStatus: varchar('to_status', { length: 20 }).notNull(),
    reasonCode: varchar('reason_code', { length: 50 }),
    reasonLabel: varchar('reason_label', { length: 100 }),
    description: text('description'),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_status_history_property').on(table.propertyId),
  ]
);

export const propertySuspensions = appSchema.table('property_suspensions', {
  id: uuid('id').primaryKey().defaultRandom(),
  propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
  reasonCode: varchar('reason_code', { length: 50 }).notNull(),
  reasonLabel: varchar('reason_label', { length: 100 }).notNull(),
  description: text('description').notNull(),
  fromDate: timestamp('from_date', { withTimezone: true }).notNull(),
  untilDate: timestamp('until_date', { withTimezone: true }),
  restoreStatus: varchar('restore_status', { length: 20 }).notNull(),
  presetId: varchar('preset_id', { length: 50 }),
  suspendedBy: uuid('suspended_by').references(() => users.id, { onDelete: 'set null' }),
  suspendedAt: timestamp('suspended_at', { withTimezone: true }).notNull().defaultNow(),
  isActive: boolean('is_active').notNull().default(true),
});

// 9. Enquiries, Viewings & Favorites
export const enquiries = appSchema.table(
  'enquiries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    landlordId: uuid('landlord_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').references(() => users.id, { onDelete: 'set null' }),
    senderName: varchar('sender_name', { length: 150 }).notNull(),
    senderPhone: varchar('sender_phone', { length: 20 }).notNull(),
    senderEmail: varchar('sender_email', { length: 255 }),
    message: text('message').notNull(),
    preferredMoveInDate: date('preferred_move_in_date'),
    tenantsCount: smallint('tenants_count'),
    status: varchar('status', { length: 20 }).notNull().default('new'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_enquiries_landlord').on(table.landlordId),
    index('idx_enquiries_sender').on(table.senderId),
  ]
);

export const viewings = appSchema.table(
  'viewings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    landlordId: uuid('landlord_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id').references(() => users.id, { onDelete: 'set null' }),
    tenantName: varchar('tenant_name', { length: 150 }).notNull(),
    tenantPhone: varchar('tenant_phone', { length: 20 }).notNull(),
    tenantEmail: varchar('tenant_email', { length: 255 }),
    preferredDate: date('preferred_date').notNull(),
    preferredTimeSlot: varchar('preferred_time_slot', { length: 20 }).notNull(),
    numberOfVisitors: smallint('number_of_visitors').notNull().default(1),
    message: text('message'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    landlordNotes: text('landlord_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_viewings_landlord').on(table.landlordId),
  ]
);

export const favorites = appSchema.table(
  'favorites',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.propertyId] }),
  ]
);

// 10. Notifications & Reports
export const notifications = appSchema.table(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    type: varchar('type', { length: 50 }).notNull(),
    linkUrl: varchar('link_url', { length: 500 }),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_notifications_user').on(table.userId, table.isRead),
  ]
);

export const propertyReports = appSchema.table('property_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
  landlordId: uuid('landlord_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reporterName: varchar('reporter_name', { length: 150 }).notNull(),
  reporterPhone: varchar('reporter_phone', { length: 20 }).notNull(),
  reporterEmail: varchar('reporter_email', { length: 255 }),
  reasonCategory: varchar('reason_category', { length: 50 }).notNull(),
  details: text('details').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  adminNotes: text('admin_notes'),
  actionTaken: varchar('action_taken', { length: 50 }).default('none'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
});

// 11. Callbacks
export const callbackRequests = appSchema.table(
  'callback_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestCode: varchar('request_code', { length: 20 }).notNull().unique(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerName: varchar('customer_name', { length: 150 }),
    loggedIn: boolean('logged_in').notNull().default(false),
    userRoleLabel: varchar('user_role_label', { length: 50 }),
    mobile: varchar('mobile', { length: 20 }).notNull(),
    email: varchar('email', { length: 255 }),
    askedFrom: varchar('asked_from', { length: 100 }).notNull(),
    draftListingSummary: varchar('draft_listing_summary', { length: 255 }),
    callTime: varchar('call_time', { length: 50 }).notNull(),
    description: text('description'),
    status: varchar('status', { length: 30 }).notNull().default('new'),
    triesCount: smallint('tries_count').notNull().default(0),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
    handlingSince: timestamp('handling_since', { withTimezone: true }),
    notes: jsonb('notes').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_callbacks_status').on(table.status),
    index('idx_callbacks_mobile').on(table.mobile),
  ]
);

export const callbackEvents = appSchema.table('callback_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  callbackId: uuid('callback_id').notNull().references(() => callbackRequests.id, { onDelete: 'cascade' }),
  staffId: uuid('staff_id').references(() => users.id, { onDelete: 'set null' }),
  staffName: varchar('staff_name', { length: 150 }),
  action: varchar('action', { length: 100 }).notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

// 12. Security, Idempotency, Rate Limiting & Auditing
export const requestIdempotency = appSchema.table(
  'request_idempotency',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scope: varchar('scope', { length: 50 }).notNull(),
    actorId: varchar('actor_id', { length: 100 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 255 }).notNull(),
    payloadHash: varchar('payload_hash', { length: 64 }).notNull(),
    resultStatus: smallint('result_status').notNull(),
    resultBody: jsonb('result_body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull().default(sql`(NOW() + INTERVAL '30 days')`),
  },
  (table) => [
    uniqueIndex('uq_idempotency').on(table.scope, table.actorId, table.idempotencyKey),
  ]
);

export const rateLimitBuckets = appSchema.table(
  'rate_limit_buckets',
  {
    scope: varchar('scope', { length: 50 }).notNull(),
    subjectHash: varchar('subject_hash', { length: 64 }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    requestCount: integer('request_count').notNull().default(1),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.subjectHash, table.windowStart] }),
  ]
);

export const auditEvents = appSchema.table(
  'audit_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: varchar('entity_id', { length: 100 }).notNull(),
    actor: varchar('actor', { length: 150 }).notNull(),
    action: varchar('action', { length: 50 }).notNull(),
    payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_entity').on(table.entityType, table.entityId),
  ]
);

// ── 7. P0 Security, Identity & Compliance Tables (Items 4, 5, 12, 13, 14) ──

export const sessions = appSchema.table(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    userAgent: text('user_agent'),
    ipAddress: varchar('ip_address', { length: 45 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_sessions_user').on(table.userId),
    index('idx_sessions_token_hash').on(table.tokenHash),
  ]
);

export const otpChallenges = appSchema.table(
  'otp_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    phone: varchar('phone', { length: 20 }).notNull(),
    verifierHash: varchar('verifier_hash', { length: 64 }).notNull(),
    attemptsCount: integer('attempts_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_otp_phone').on(table.phone),
  ]
);

export const staffProfiles = appSchema.table(
  'staff_profiles',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    staffRole: varchar('staff_role', { length: 40 }).notNull(), // super_admin, verification_staff, support_staff
    credentialHash: varchar('credential_hash', { length: 255 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  }
);

export const importRuns = appSchema.table(
  'import_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    source: varchar('source', { length: 50 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    manifestChecksum: varchar('manifest_checksum', { length: 64 }).notNull(),
    recordsCount: integer('records_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  }
);

export const importRecords = appSchema.table(
  'import_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id').notNull().references(() => importRuns.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    sourceId: varchar('source_id', { length: 100 }).notNull(),
    targetId: uuid('target_id'),
    status: varchar('status', { length: 30 }).notNull(),
    details: jsonb('details').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_import_records_run').on(table.runId),
  ]
);

export const listingCounters = appSchema.table(
  'listing_counters',
  {
    cityId: uuid('city_id').primaryKey().references(() => cities.id, { onDelete: 'cascade' }),
    nextNumber: integer('next_number').notNull().default(1001),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  }
);

export const policyVersions = appSchema.table(
  'policy_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    policyType: varchar('policy_type', { length: 50 }).notNull(), // terms, privacy, kyc
    version: varchar('version', { length: 20 }).notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
  }
);

export const consentRecords = appSchema.table(
  'consent_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    policyVersionId: uuid('policy_version_id').references(() => policyVersions.id),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_consent_user').on(table.userId),
  ]
);

export const grievances = appSchema.table(
  'grievances',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ticketNumber: varchar('ticket_number', { length: 30 }).notNull().unique(),
    complainantName: varchar('complainant_name', { length: 150 }).notNull(),
    complainantPhone: varchar('complainant_phone', { length: 20 }).notNull(),
    complainantEmail: varchar('complainant_email', { length: 255 }),
    category: varchar('category', { length: 50 }).notNull(),
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    status: varchar('status', { length: 30 }).notNull().default('open'), // open, acknowledged, in_review, resolved, dismissed
    ackDeadline: timestamp('ack_deadline', { withTimezone: true }).notNull(),
    resolutionDeadline: timestamp('resolution_deadline', { withTimezone: true }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_grievances_ticket').on(table.ticketNumber),
    index('idx_grievances_status').on(table.status),
  ]
);

export const messageLog = appSchema.table(
  'message_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recipientPhone: varchar('recipient_phone', { length: 20 }).notNull(),
    channel: varchar('channel', { length: 20 }).notNull(), // sms, whatsapp, email
    templateName: varchar('template_name', { length: 50 }),
    status: varchar('status', { length: 30 }).notNull(), // sent, delivered, failed
    providerRef: varchar('provider_ref', { length: 100 }),
    costPaise: integer('cost_paise').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_message_recipient').on(table.recipientPhone),
  ]
);

export const contactReveals = appSchema.table(
  'contact_reveals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id').notNull().references(() => properties.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id').references(() => users.id, { onDelete: 'set null' }),
    tenantPhone: varchar('tenant_phone', { length: 20 }).notNull(),
    landlordId: uuid('landlord_id').references(() => users.id, { onDelete: 'set null' }),
    landlordPhone: varchar('landlord_phone', { length: 20 }).notNull(),
    channel: varchar('channel', { length: 20 }).notNull().default('whatsapp'),
    revealedAt: timestamp('revealed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_contact_reveals_tenant').on(table.tenantPhone),
    index('idx_contact_reveals_property').on(table.propertyId),
  ]
);

export const blockedContacts = appSchema.table(
  'blocked_contacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identifier: varchar('identifier', { length: 50 }).notNull().unique(), // phone number or IP
    blockType: varchar('block_type', { length: 20 }).notNull().default('phone'),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  }
);
