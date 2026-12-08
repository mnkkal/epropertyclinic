import { relations } from 'drizzle-orm';
import {
  cities,
  localities,
  users,
  userRoles,
  tenantPreferences,
  mediaAssets,
  assetLocations,
  properties,
  propertyIdAliases,
  propertyAddresses,
  propertyDetails,
  propertyTerms,
  amenities,
  propertyAmenities,
  propertyMedia,
  propertyCoverMedia,
  verificationDocuments,
  documentAccessLogs,
  listingDrafts,
  propertyStatusHistory,
  propertySuspensions,
  enquiries,
  viewings,
  favorites,
  notifications,
  propertyReports,
  callbackRequests,
  callbackEvents,
} from './app';
import {
  backupPolicies,
  backupRuns,
  backupArtifacts,
  backupItems,
  assetBackupHolds,
  restoreRuns,
  restoreItems,
} from './ops';

// App Relations
export const citiesRelations = relations(cities, ({ many }) => ({
  localities: many(localities),
}));

export const localitiesRelations = relations(localities, ({ one, many }) => ({
  city: one(cities, {
    fields: [localities.cityId],
    references: [cities.id],
  }),
  addresses: many(propertyAddresses),
}));

export const usersRelations = relations(users, ({ many, one }) => ({
  roles: many(userRoles),
  tenantPreferences: one(tenantPreferences, {
    fields: [users.id],
    references: [tenantPreferences.userId],
  }),
  ownedProperties: many(properties, { relationName: 'landlordProperties' }),
  verificationDocuments: many(verificationDocuments, { relationName: 'ownerDocuments' }),
  listingDraft: one(listingDrafts, {
    fields: [users.id],
    references: [listingDrafts.userId],
  }),
  sentEnquiries: many(enquiries, { relationName: 'senderEnquiries' }),
  receivedEnquiries: many(enquiries, { relationName: 'landlordEnquiries' }),
  viewingsAsTenant: many(viewings, { relationName: 'tenantViewings' }),
  viewingsAsLandlord: many(viewings, { relationName: 'landlordViewings' }),
  favorites: many(favorites),
  notifications: many(notifications),
  callbackRequests: many(callbackRequests),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one, many }) => ({
  owner: one(users, {
    fields: [mediaAssets.ownerId],
    references: [users.id],
  }),
  locations: many(assetLocations),
  propertyMedia: many(propertyMedia),
}));

export const assetLocationsRelations = relations(assetLocations, ({ one }) => ({
  asset: one(mediaAssets, {
    fields: [assetLocations.assetId],
    references: [mediaAssets.id],
  }),
}));

export const propertiesRelations = relations(properties, ({ one, many }) => ({
  landlord: one(users, {
    fields: [properties.landlordId],
    references: [users.id],
    relationName: 'landlordProperties',
  }),
  moderator: one(users, {
    fields: [properties.moderatedBy],
    references: [users.id],
  }),
  address: one(propertyAddresses, {
    fields: [properties.id],
    references: [propertyAddresses.propertyId],
  }),
  details: one(propertyDetails, {
    fields: [properties.id],
    references: [propertyDetails.propertyId],
  }),
  terms: one(propertyTerms, {
    fields: [properties.id],
    references: [propertyTerms.propertyId],
  }),
  media: many(propertyMedia),
  coverMedia: one(propertyCoverMedia, {
    fields: [properties.id],
    references: [propertyCoverMedia.propertyId],
  }),
  amenities: many(propertyAmenities),
  aliases: many(propertyIdAliases),
  verificationDocuments: many(verificationDocuments),
  statusHistory: many(propertyStatusHistory),
  suspensions: many(propertySuspensions),
  enquiries: many(enquiries),
  viewings: many(viewings),
  favorites: many(favorites),
  reports: many(propertyReports),
}));

export const propertyMediaRelations = relations(propertyMedia, ({ one }) => ({
  property: one(properties, {
    fields: [propertyMedia.propertyId],
    references: [properties.id],
  }),
  asset: one(mediaAssets, {
    fields: [propertyMedia.assetId],
    references: [mediaAssets.id],
  }),
}));

export const propertyCoverMediaRelations = relations(propertyCoverMedia, ({ one }) => ({
  property: one(properties, {
    fields: [propertyCoverMedia.propertyId],
    references: [properties.id],
  }),
}));

export const propertyAddressesRelations = relations(propertyAddresses, ({ one }) => ({
  property: one(properties, {
    fields: [propertyAddresses.propertyId],
    references: [properties.id],
  }),
  city: one(cities, {
    fields: [propertyAddresses.cityId],
    references: [cities.id],
  }),
  locality: one(localities, {
    fields: [propertyAddresses.localityId],
    references: [localities.id],
  }),
}));

export const propertyAmenitiesRelations = relations(propertyAmenities, ({ one }) => ({
  property: one(properties, {
    fields: [propertyAmenities.propertyId],
    references: [properties.id],
  }),
  amenity: one(amenities, {
    fields: [propertyAmenities.amenityId],
    references: [amenities.id],
  }),
}));

export const verificationDocumentsRelations = relations(verificationDocuments, ({ one, many }) => ({
  owner: one(users, {
    fields: [verificationDocuments.ownerId],
    references: [users.id],
    relationName: 'ownerDocuments',
  }),
  property: one(properties, {
    fields: [verificationDocuments.propertyId],
    references: [properties.id],
  }),
  asset: one(mediaAssets, {
    fields: [verificationDocuments.assetId],
    references: [mediaAssets.id],
  }),
  accessLogs: many(documentAccessLogs),
}));

export const documentAccessLogsRelations = relations(documentAccessLogs, ({ one }) => ({
  document: one(verificationDocuments, {
    fields: [documentAccessLogs.documentId],
    references: [verificationDocuments.id],
  }),
  accessor: one(users, {
    fields: [documentAccessLogs.accessedBy],
    references: [users.id],
  }),
}));

export const callbackRequestsRelations = relations(callbackRequests, ({ one, many }) => ({
  user: one(users, {
    fields: [callbackRequests.userId],
    references: [users.id],
  }),
  handler: one(users, {
    fields: [callbackRequests.handledBy],
    references: [users.id],
  }),
  events: many(callbackEvents),
}));

export const callbackEventsRelations = relations(callbackEvents, ({ one }) => ({
  request: one(callbackRequests, {
    fields: [callbackEvents.callbackId],
    references: [callbackRequests.id],
  }),
  staff: one(users, {
    fields: [callbackEvents.staffId],
    references: [users.id],
  }),
}));

// Ops Relations
export const backupRunsRelations = relations(backupRuns, ({ one, many }) => ({
  policy: one(backupPolicies, {
    fields: [backupRuns.policyId],
    references: [backupPolicies.id],
  }),
  artifacts: many(backupArtifacts),
  items: many(backupItems),
  holds: many(assetBackupHolds),
}));

export const restoreRunsRelations = relations(restoreRuns, ({ one, many }) => ({
  sourceRun: one(backupRuns, {
    fields: [restoreRuns.sourceRunId],
    references: [backupRuns.id],
  }),
  items: many(restoreItems),
}));
