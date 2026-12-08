import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDb, closeDb, schema } from '../../src/lib/db/client';
import { eq, sql } from 'drizzle-orm';

// Deterministic UUID v5-style generator
export function deterministicUuid(namespace: string, input: string): string {
  const hash = crypto.createHash('sha256').update(`${namespace}:${input}`).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '4' + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0') + hash.substring(18, 20),
    hash.substring(20, 32),
  ].join('-');
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface LegacyJson {
  properties?: any[];
  users?: any[];
  enquiries?: any[];
  viewings?: any[];
  notifications?: any[];
  reports?: any[];
  favorites?: Record<string, string[]>;
  deletedListings?: any[];
  documentAccessLogs?: any[];
  otpChallenges?: Record<string, any>;
  callbackRequests?: any[];
  listingDrafts?: Record<string, any>;
}

export function loadLegacyJson(customPath?: string): { data: LegacyJson; filePath: string } {
  const candidates = [
    customPath,
    process.env.LEGACY_JSON_PATH,
    path.resolve(process.cwd(), '.vassgo-data/db.json'),
    path.resolve(process.cwd(), 'vassgo_store.json'),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const raw = fs.readFileSync(candidate, 'utf8');
      return { data: JSON.parse(raw), filePath: candidate };
    }
  }

  throw new Error(`Legacy JSON database file not found. Checked: ${candidates.join(', ')}`);
}

export async function inspectLegacyData(customPath?: string) {
  const { data, filePath } = loadLegacyJson(customPath);
  console.log(`\n======================================================`);
  console.log(`🔍 VASSGO LEGACY DATA AUDIT & INSPECTION`);
  console.log(`======================================================`);
  console.log(`Source File: ${filePath}`);

  const propCount = data.properties?.length || 0;
  const userCount = data.users?.length || 0;
  const enqCount = data.enquiries?.length || 0;
  const viewCount = data.viewings?.length || 0;
  const notifCount = data.notifications?.length || 0;
  const reportCount = data.reports?.length || 0;
  const favKeys = Object.keys(data.favorites || {}).length;
  const draftKeys = Object.keys(data.listingDrafts || {}).length;
  const cbCount = data.callbackRequests?.length || 0;
  const docLogCount = data.documentAccessLogs?.length || 0;

  console.log(`\nEntities Found:`);
  console.log(`- Properties:           ${propCount}`);
  console.log(`- Users:                ${userCount}`);
  console.log(`- Enquiries:            ${enqCount}`);
  console.log(`- Viewings:             ${viewCount}`);
  console.log(`- Notifications:        ${notifCount}`);
  console.log(`- Reports:              ${reportCount}`);
  console.log(`- Favorites User Sets:  ${favKeys}`);
  console.log(`- Listing Drafts:       ${draftKeys}`);
  console.log(`- Callback Requests:    ${cbCount}`);
  console.log(`- Document Access Logs: ${docLogCount}`);

  // Reference checks
  const userIds = new Set((data.users || []).map((u) => u.id));
  const missingLandlords: string[] = [];
  let totalPhotos = 0;
  let totalDocs = 0;

  for (const prop of data.properties || []) {
    if (prop.landlordId && !userIds.has(prop.landlordId)) {
      missingLandlords.push(`Property ${prop.id} -> Landlord ${prop.landlordId}`);
    }
    totalPhotos += prop.images?.length || 0;
    if (prop.verification?.identityDoc?.id) totalDocs++;
    if (prop.verification?.ownershipDoc?.id) totalDocs++;
  }

  console.log(`- Total Property Photos:   ${totalPhotos}`);
  console.log(`- Total Verification Docs: ${totalDocs}`);

  if (missingLandlords.length > 0) {
    console.warn(`\n⚠️ Referential Integrity Warnings:`);
    for (const warn of missingLandlords) console.warn(`  ${warn}`);
  } else {
    console.log(`\n✅ Referential Integrity Check: 100% matched landlord foreign keys.`);
  }

  console.log(`======================================================\n`);
  return { propCount, userCount, cbCount, draftKeys, totalPhotos, totalDocs };
}

export interface ImportResult {
  users: number;
  userRoles: number;
  properties: number;
  propertyAddresses: number;
  propertyDetails: number;
  propertyTerms: number;
  propertyMedia: number;
  propertyCoverMedia: number;
  verificationDocuments: number;
  statusHistory: number;
  callbacks: number;
  callbackEvents: number;
  drafts: number;
  notifications: number;
  favorites: number;
  aliases: number;
  documentAccessLogs: number;
  enquiries: number;
  viewings: number;
  deletedListings: number;
}

export async function executeImport(options: {
  isDryRun: boolean;
  customPath?: string;
  connectionString?: string;
}): Promise<ImportResult> {
  const { data, filePath } = loadLegacyJson(options.customPath);
  console.log(`\nExecuting ${options.isDryRun ? 'DRY-RUN simulation (will rollback)' : 'DATA IMPORT'} from ${filePath}...`);

  if (options.connectionString) {
    process.env.DATABASE_URL = options.connectionString;
    process.env.PC_ALLOW_REMOTE_CONNECTIONS = 'true';
    process.env.PC_ENV = 'production';
    await closeDb();
  }

  const db = await getDb(options.connectionString ? { connectionString: options.connectionString } : undefined);

  const JAIPUR_CITY_ID = '00000000-0000-0000-0000-000000000001';

  // Ensure Jaipur city exists
  const existingCity = await db.select().from(schema.cities).where(eq(schema.cities.id, JAIPUR_CITY_ID)).limit(1);
  if (existingCity.length === 0) {
    await db.insert(schema.cities).values({
      id: JAIPUR_CITY_ID,
      name: 'Jaipur',
      slug: 'jaipur',
      state: 'Rajasthan',
      isActive: true,
    });
  }

  // Pre-load existing localities
  const existingLocs = await db.select().from(schema.localities).where(eq(schema.localities.cityId, JAIPUR_CITY_ID));
  const localityMap = new Map<string, string>(); // slug -> id
  for (const loc of existingLocs) {
    localityMap.set(loc.slug, loc.id);
    localityMap.set(loc.name.toLowerCase().trim(), loc.id);
  }

  // Pre-load amenities
  const existingAmenities = await db.select().from(schema.amenities);
  const amenityMap = new Map<string, string>(); // lowercase name -> id
  for (const a of existingAmenities) {
    amenityMap.set(a.name.toLowerCase().trim(), a.id);
  }

  const result: ImportResult = {
    users: 0,
    userRoles: 0,
    properties: 0,
    propertyAddresses: 0,
    propertyDetails: 0,
    propertyTerms: 0,
    propertyMedia: 0,
    propertyCoverMedia: 0,
    verificationDocuments: 0,
    statusHistory: 0,
    callbacks: 0,
    callbackEvents: 0,
    drafts: 0,
    notifications: 0,
    favorites: 0,
    aliases: 0,
    documentAccessLogs: 0,
    enquiries: 0,
    viewings: 0,
    deletedListings: 0,
  };

  // Map user legacy ID to deterministic UUID
  const userUuidMap = new Map<string, string>();

  const existingDocUuids = new Set<string>();
  const existingPropUuids = new Set<string>();

  const executeMigration = async (targetDb: any) => {
    console.log('Migrating users (Item 16: One phone = one customer deduplication)...');
    // 1. Users & Roles (Deduplicate customers so one phone number = one customer)
    const seenPhones = new Map<string, string>(); // cleanPhone -> userUuid
    let adminPhoneCounter = 1;

    for (const u of data.users || []) {
      const isStaff = u.role === 'admin' || Boolean(u.adminStaffRole);
      let cleanPhone = u.phone ? u.phone.replace(/\D/g, '').slice(-10) : '';

      if (isStaff) {
        if (!cleanPhone || cleanPhone === '9876500000') {
          cleanPhone = `987650000${adminPhoneCounter++}`;
        }
      }

      if (!isStaff && seenPhones.has(cleanPhone)) {
        // Map duplicate user's legacy ID to the canonical customer UUID
        const canonicalUuid = seenPhones.get(cleanPhone)!;
        userUuidMap.set(u.id, canonicalUuid);
        continue;
      }

      const userUuid = deterministicUuid('vassgo:user', u.id);
      userUuidMap.set(u.id, userUuid);
      if (cleanPhone) seenPhones.set(cleanPhone, userUuid);

      const email = u.email && u.email.trim() ? u.email.trim() : null;

      await targetDb.insert(schema.users).values({
        id: userUuid,
        legacyId: u.id,
        name: u.name || 'User',
        email,
        phone: cleanPhone || `000000000${adminPhoneCounter++}`,
        accountStatus: u.accountStatus || 'active',
        kycStatus: u.kycStatus || 'pending',
        adminTitle: u.adminTitle || null,
        memberSince: u.memberSince || 'Jan 2026',
        responseTime: u.responseTime || 'Usually replies in 15 mins',
        phoneVerified: u.phoneVerified === true,
        identityVerified: u.identityVerified === true,
        propertyVerified: u.propertyVerified === true,
        vassgoVerified: u.vassgoVerified === true,
        verifiedLandlord: u.verifiedLandlord === true,
        isLifetimeFree: u.isLifetimeFree === true,
        version: 1,
        createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
        updatedAt: u.updatedAt ? new Date(u.updatedAt) : new Date(),
      }).onConflictDoNothing();

      const userRole = u.role || 'customer';
      await targetDb.insert(schema.userRoles).values({
        userId: userUuid,
        role: userRole,
        adminStaffRole: u.adminStaffRole || null,
      }).onConflictDoNothing();

      result.users++;
      result.userRoles++;
    }

    // 2. Ensure missing localities exist
    console.log('Migrating localities...');
    for (const prop of data.properties || []) {
      const locName = prop.locality?.trim() || 'Vaishali Nagar';
      const locSlug = slugify(locName);
      if (!localityMap.has(locSlug) && !localityMap.has(locName.toLowerCase())) {
        const newLocId = deterministicUuid('vassgo:locality', locSlug);
        await targetDb.insert(schema.localities).values({
          id: newLocId,
          cityId: JAIPUR_CITY_ID,
          name: locName,
          slug: locSlug,
          pincodes: prop.pincode ? [prop.pincode] : ['302001'],
          isActive: true,
        }).onConflictDoNothing();
        localityMap.set(locSlug, newLocId);
        localityMap.set(locName.toLowerCase(), newLocId);
      }
    }

    // 3. Properties and related tables
    console.log('Migrating properties...');
    for (const p of data.properties || []) {
      console.log('  Property:', p.id);
      const propUuid = deterministicUuid('vassgo:property', p.id);
      const landlordUuid = userUuidMap.get(p.landlordId) || userUuidMap.get('usr-mw1g4e08-3php') || JAIPUR_CITY_ID;
      const listingCode = p.id;
      const slug = `${slugify(p.title || 'property')}-${listingCode.toLowerCase()}`;

      await targetDb.insert(schema.properties).values({
        id: propUuid,
        listingCode,
        slug,
        landlordId: landlordUuid,
        title: p.title || 'Untitled Property',
        description: p.description || '',
        status: p.status || 'pending',
        isOwner: p.isOwner ?? true,
        landlordVerified: p.landlordVerified ?? false,
        verifiedProperty: p.verifiedProperty ?? false,
        featured: p.featured ?? false,
        rejectionReason: p.rejectionReason || null,
        rejectionReasonCode: p.rejectionReasonCode || null,
        viewsCount: p.views || 0,
        enquiriesCount: p.enquiriesCount || 0,
        reviewsCount: p.reviewsCount || 0,
        rating: p.rating ? String(p.rating) : '0.00',
        isAvailable: p.isAvailable ?? true,
        lastAvailabilityConfirmedAt: p.lastAvailabilityConfirmedAt ? new Date(p.lastAvailabilityConfirmedAt) : null,
        inquiriesPaused: p.inquiriesPaused ?? false,
        inquiriesPausedReason: p.inquiriesPausedReason || null,
        version: 1,
        createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
        updatedAt: p.updatedAt ? new Date(p.updatedAt) : new Date(),
      }).onConflictDoNothing();
      result.properties++;
      existingPropUuids.add(propUuid);

      // Aliases
      await targetDb.insert(schema.propertyIdAliases).values({
        legacyId: p.id,
        propertyId: propUuid,
        source: 'legacy_json',
      }).onConflictDoNothing();
      result.aliases++;

      // Address
      const locName = p.locality?.trim() || 'Vaishali Nagar';
      const localityId = localityMap.get(slugify(locName)) || localityMap.get(locName.toLowerCase()) || Array.from(localityMap.values())[0];

      await targetDb.insert(schema.propertyAddresses).values({
        propertyId: propUuid,
        fullAddress: p.address || 'Address on request',
        cityId: JAIPUR_CITY_ID,
        localityId: localityId,
        pincode: p.pincode || '302001',
        state: p.state || 'Rajasthan',
        landmark: p.landmark || null,
        latitude: p.lat ? String(p.lat) : null,
        longitude: p.lng ? String(p.lng) : null,
      }).onConflictDoNothing();
      result.propertyAddresses++;

      // Details
      await targetDb.insert(schema.propertyDetails).values({
        propertyId: propUuid,
        propertyType: p.propertyType || 'Apartment',
        bhk: p.bhk ?? 1,
        bathrooms: p.bathrooms ?? 1,
        balconies: p.balconies ?? 0,
        carpetArea: String(p.carpetArea || 500),
        areaUnit: 'sqft',
        superArea: p.superArea ? String(p.superArea) : null,
        floor: p.floor ?? 1,
        totalFloors: p.totalFloors ?? 1,
        facing: p.facing || null,
        furnishing: p.furnishing || 'Unfurnished',
        parking: p.parking || 'None',
        ageOfPropertyYears: p.ageOfPropertyYears ?? 0,
      }).onConflictDoNothing();
      result.propertyDetails++;

      // Terms
      await targetDb.insert(schema.propertyTerms).values({
        propertyId: propUuid,
        rent: String(p.rent || 10000),
        depositType: p.deposit ? 'Fixed' : '1 Month',
        depositAmount: p.deposit ? String(p.deposit) : null,
        maintenanceType: p.maintenanceCharges ? 'Fixed' : 'Included in rent',
        maintenanceAmount: p.maintenanceCharges ? String(p.maintenanceCharges) : null,
        waterType: p.waterCharges || 'Included',
        electricityType: p.electricityCharges || 'As per meter',
        negotiable: p.negotiable ?? false,
        preferredTenants: p.preferredTenants || 'Any',
        availableFrom: p.availableFrom ? p.availableFrom.substring(0, 10) : new Date().toISOString().substring(0, 10),
      }).onConflictDoNothing();
      result.propertyTerms++;

      // Amenities
      if (Array.isArray(p.amenities)) {
        for (const amName of p.amenities) {
          const lower = amName.toLowerCase().trim();
          let amId = amenityMap.get(lower);
          if (!amId) {
            amId = deterministicUuid('vassgo:amenity', lower);
            await targetDb.insert(schema.amenities).values({
              id: amId,
              name: amName,
            }).onConflictDoNothing();
            amenityMap.set(lower, amId);
          }
          await targetDb.insert(schema.propertyAmenities).values({
            propertyId: propUuid,
            amenityId: amId,
          }).onConflictDoNothing();
        }
      }

      // Media
      if (Array.isArray(p.images)) {
        let order = 0;
        let coverAssetId: string | null = null;
        for (const imgUrl of p.images) {
          const assetUuid = deterministicUuid('vassgo:asset', `${propUuid}:${imgUrl}`);
          const isDataUri = typeof imgUrl === 'string' && imgUrl.startsWith('data:');
          const cleanName = isDataUri ? 'embedded-image.png' : path.basename(imgUrl.split('?')[0]);
          const filename = (cleanName && cleanName.length < 200 ? cleanName : 'photo.jpg').substring(0, 250);
          const provider = (typeof imgUrl === 'string' && imgUrl.includes('cloudinary')) ? 'cloudinary' : 'local';

          await targetDb.insert(schema.mediaAssets).values({
            id: assetUuid,
            ownerId: landlordUuid,
            purpose: 'property_photo',
            visibility: 'public',
            filename,
            originalFilename: filename,
            mimeType: isDataUri ? 'image/png' : 'image/jpeg',
            byteSize: isDataUri ? imgUrl.length : 100000,
            lifecycleState: 'ready',
          }).onConflictDoNothing();

          await targetDb.insert(schema.assetLocations).values({
            assetId: assetUuid,
            provider,
            storageKey: imgUrl,
            publicId: imgUrl,
            isPrimary: true,
          }).onConflictDoNothing();

          await targetDb.insert(schema.propertyMedia).values({
            propertyId: propUuid,
            assetId: assetUuid,
            sortOrder: order,
            roomLabel: order === 0 ? 'Living Room' : `Photo ${order + 1}`,
          }).onConflictDoNothing({
            target: [schema.propertyMedia.propertyId, schema.propertyMedia.assetId]
          });

          if (order === 0) {
            coverAssetId = assetUuid;
          }
          order++;
          result.propertyMedia++;
        }

        if (coverAssetId) {
          await targetDb.insert(schema.propertyCoverMedia).values({
            propertyId: propUuid,
            assetId: coverAssetId,
          }).onConflictDoNothing();
          result.propertyCoverMedia++;
        }
      }

      // Verification Documents
      if (p.verification) {
        const v = p.verification;
        if (v.identityDoc?.id) {
          const docAssetId = deterministicUuid('vassgo:asset', v.identityDoc.id);
          await targetDb.insert(schema.mediaAssets).values({
            id: docAssetId,
            ownerId: landlordUuid,
            purpose: 'identity_proof',
            visibility: 'private',
            filename: v.identityDoc.name || 'id.pdf',
            originalFilename: v.identityDoc.originalName || 'id.pdf',
            mimeType: v.identityDoc.mimeType || 'application/pdf',
            byteSize: v.identityDoc.size || 50000,
            lifecycleState: 'ready',
          }).onConflictDoNothing();

          await targetDb.insert(schema.assetLocations).values({
            assetId: docAssetId,
            provider: 'local',
            storageKey: `/documents/${v.identityDoc.name || v.identityDoc.id}`,
            publicId: v.identityDoc.id,
            isPrimary: true,
          }).onConflictDoNothing();

          const docUuid = deterministicUuid('vassgo:doc', v.identityDoc.id);
          existingDocUuids.add(docUuid);
          await targetDb.insert(schema.verificationDocuments).values({
            id: docUuid,
            ownerId: landlordUuid,
            propertyId: propUuid,
            assetId: docAssetId,
            legacyHandle: v.identityDoc.id,
            docType: v.identityDocType || 'aadhaar',
            docOtherName: v.identityDocOtherName || null,
            attachmentRole: 'identity_doc',
            skipReason: v.identitySkipReason || null,
            skipReasonOther: v.identitySkipReasonOther || null,
            reviewStatus: p.verifiedProperty ? 'approved' : 'pending',
          }).onConflictDoNothing();
          result.verificationDocuments++;
        }

        if (v.ownershipDoc?.id) {
          const docAssetId = deterministicUuid('vassgo:asset', v.ownershipDoc.id);
          await targetDb.insert(schema.mediaAssets).values({
            id: docAssetId,
            ownerId: landlordUuid,
            purpose: 'address_proof',
            visibility: 'private',
            filename: v.ownershipDoc.name || 'ownership.pdf',
            originalFilename: v.ownershipDoc.originalName || 'ownership.pdf',
            mimeType: v.ownershipDoc.mimeType || 'application/pdf',
            byteSize: v.ownershipDoc.size || 50000,
            lifecycleState: 'ready',
          }).onConflictDoNothing();

          await targetDb.insert(schema.assetLocations).values({
            assetId: docAssetId,
            provider: 'local',
            storageKey: `/documents/${v.ownershipDoc.name || v.ownershipDoc.id}`,
            publicId: v.ownershipDoc.id,
            isPrimary: true,
          }).onConflictDoNothing();

          const docUuid = deterministicUuid('vassgo:doc', v.ownershipDoc.id);
          existingDocUuids.add(docUuid);
          await targetDb.insert(schema.verificationDocuments).values({
            id: docUuid,
            ownerId: landlordUuid,
            propertyId: propUuid,
            assetId: docAssetId,
            legacyHandle: v.ownershipDoc.id,
            docType: v.ownershipDocType || 'electricity_water_bill',
            docOtherName: v.ownershipDocOtherName || null,
            attachmentRole: 'ownership_doc',
            skipReason: v.addressSkipReason || null,
            skipReasonOther: v.addressSkipReasonOther || null,
            reviewStatus: p.verifiedProperty ? 'approved' : 'pending',
          }).onConflictDoNothing();
          result.verificationDocuments++;
        }
      }

      // Status history
      if (Array.isArray(p.auditHistory)) {
        for (const h of p.auditHistory) {
          const histUuid = deterministicUuid('vassgo:event', h.id || `${propUuid}:${h.at}`);
          await targetDb.insert(schema.propertyStatusHistory).values({
            id: histUuid,
            propertyId: propUuid,
            actorName: h.actor || 'System',
            fromStatus: h.fromStatus || null,
            toStatus: h.toStatus || 'pending',
            at: h.at ? new Date(h.at) : new Date(),
          }).onConflictDoNothing();
          result.statusHistory++;
        }
      }
    }

    // 4. Callbacks & Events
    for (const cb of data.callbackRequests || []) {
      const cbUuid = deterministicUuid('vassgo:callback', cb.id);
      const userUuid = cb.userId ? userUuidMap.get(cb.userId) : null;

      await targetDb.insert(schema.callbackRequests).values({
        id: cbUuid,
        requestCode: cb.requestCode || 'CB-0001',
        userId: userUuid || null,
        customerName: cb.customerName || null,
        loggedIn: cb.loggedIn ?? false,
        userRoleLabel: cb.userRoleLabel || null,
        mobile: cb.mobile || '0000000000',
        email: cb.email || null,
        askedFrom: cb.askedFrom || 'Home',
        draftListingSummary: cb.draftListingSummary || null,
        callTime: cb.callTime || 'Any time',
        description: cb.description || null,
        status: cb.status || 'new',
        triesCount: cb.triesCount ?? 0,
        notes: cb.notes || {},
        createdAt: cb.createdAt ? new Date(cb.createdAt) : new Date(),
        updatedAt: cb.updatedAt ? new Date(cb.updatedAt) : new Date(),
      }).onConflictDoNothing();
      result.callbacks++;

      if (Array.isArray(cb.history)) {
        for (const ev of cb.history) {
          const evUuid = deterministicUuid('vassgo:event', ev.id || `${cbUuid}:${ev.at}`);
          await targetDb.insert(schema.callbackEvents).values({
            id: evUuid,
            callbackId: cbUuid,
            staffName: ev.staffName || null,
            action: ev.action || 'Event recorded',
            at: ev.at ? new Date(ev.at) : new Date(),
          }).onConflictDoNothing();
          result.callbackEvents++;
        }
      }
    }

    // 5. Listing Drafts
    for (const [legacyUserId, draftObj] of Object.entries(data.listingDrafts || {})) {
      const userUuid = userUuidMap.get(legacyUserId);
      if (userUuid) {
        const draftUuid = deterministicUuid('vassgo:draft', legacyUserId);
        const draftData = (draftObj as any)?.data || draftObj;
        const step = (draftData as any)?.step || 1;

        await targetDb.insert(schema.listingDrafts).values({
          id: draftUuid,
          userId: userUuid,
          step,
          formData: draftData,
          version: 1,
          updatedAt: (draftObj as any)?.updatedAt ? new Date((draftObj as any).updatedAt) : new Date(),
        }).onConflictDoNothing();
        result.drafts++;
      }
    }

    // 6. Notifications
    for (const n of data.notifications || []) {
      const userUuid = n.userId ? userUuidMap.get(n.userId) : null;
      if (userUuid) {
        const notifUuid = deterministicUuid('vassgo:notif', n.id || `${userUuid}:${n.createdAt}`);
        await targetDb.insert(schema.notifications).values({
          id: notifUuid,
          userId: userUuid,
          title: n.title || 'Notification',
          message: n.message || '',
          type: n.type || 'system',
          linkUrl: n.linkUrl || null,
          isRead: n.isRead ?? false,
          createdAt: n.createdAt ? new Date(n.createdAt) : new Date(),
        }).onConflictDoNothing();
        result.notifications++;
      }
    }

    // 7. Favorites
    for (const [legacyUserId, propList] of Object.entries(data.favorites || {})) {
      const userUuid = userUuidMap.get(legacyUserId);
      if (userUuid && Array.isArray(propList)) {
        for (const legacyPropId of propList) {
          const propUuid = deterministicUuid('vassgo:property', legacyPropId);
          if (existingPropUuids.has(propUuid)) {
            await targetDb.insert(schema.favorites).values({
              userId: userUuid,
              propertyId: propUuid,
            }).onConflictDoNothing();
            result.favorites++;
          }
        }
      }
    }

    // 8. Document Access Logs
    for (const log of data.documentAccessLogs || []) {
      const userUuid = log.accessedBy ? userUuidMap.get(log.accessedBy) : null;
      const docUuid = log.documentId ? deterministicUuid('vassgo:doc', log.documentId) : null;
      const validDocUuid = docUuid && existingDocUuids.has(docUuid) ? docUuid : null;
      if (userUuid) {
        const logUuid = deterministicUuid('vassgo:event', log.id || `${log.documentId}:${log.accessedAt}`);
        await targetDb.insert(schema.documentAccessLogs).values({
          id: logUuid,
          documentId: validDocUuid,
          documentHandle: log.documentId || null,
          accessedBy: userUuid,
          accessorRole: log.accessorRole || 'owner',
          accessorName: log.accessorName || 'User',
          action: log.action || 'view',
          accessedAt: log.accessedAt ? new Date(log.accessedAt) : new Date(),
        }).onConflictDoNothing();
        result.documentAccessLogs++;
      }
    }

    // 9. Enquiries
    for (const enq of data.enquiries || []) {
      const propUuid = deterministicUuid('vassgo:property', enq.propertyId);
      const landlordUuid = userUuidMap.get(enq.landlordId);
      const senderUuid = enq.senderId ? userUuidMap.get(enq.senderId) : null;
      if (propUuid && landlordUuid && existingPropUuids.has(propUuid)) {
        const enqUuid = deterministicUuid('vassgo:enquiry', enq.id);
        await targetDb.insert(schema.enquiries).values({
          id: enqUuid,
          propertyId: propUuid,
          landlordId: landlordUuid,
          senderId: senderUuid || null,
          senderName: enq.senderName || 'Prospective Tenant',
          senderPhone: enq.senderPhone || '0000000000',
          senderEmail: enq.senderEmail || null,
          message: enq.message || 'I am interested in this property.',
          tenantsCount: enq.tenantsCount || 1,
          status: enq.status || 'new',
          createdAt: enq.createdAt ? new Date(enq.createdAt) : new Date(),
          updatedAt: enq.createdAt ? new Date(enq.createdAt) : new Date(),
        }).onConflictDoNothing();
        result.enquiries++;
      } else {
        // Preserved in audit events so historical enquiry record is never lost
        const enqTombUuid = deterministicUuid('vassgo:event', enq.id);
        await targetDb.insert(schema.auditEvents).values({
          id: enqTombUuid,
          entityType: 'enquiry_tombstone',
          entityId: enq.id,
          actor: enq.senderName || 'Prospective Tenant',
          action: 'enquiry_archived_deleted_property',
          payload: enq,
          createdAt: enq.createdAt ? new Date(enq.createdAt) : new Date(),
        }).onConflictDoNothing();
        result.enquiries++;
      }
    }

    // 10. Viewings
    for (const vw of data.viewings || []) {
      const propUuid = deterministicUuid('vassgo:property', vw.propertyId);
      const landlordUuid = userUuidMap.get(vw.landlordId);
      const tenantUuid = vw.tenantId ? userUuidMap.get(vw.tenantId) : null;
      if (propUuid && landlordUuid && existingPropUuids.has(propUuid)) {
        const vwUuid = deterministicUuid('vassgo:viewing', vw.id);
        await targetDb.insert(schema.viewings).values({
          id: vwUuid,
          propertyId: propUuid,
          landlordId: landlordUuid,
          tenantId: tenantUuid || null,
          tenantName: vw.tenantName || 'Tenant',
          tenantPhone: vw.tenantPhone || '0000000000',
          tenantEmail: vw.tenantEmail || null,
          preferredDate: vw.preferredDate ? vw.preferredDate.substring(0, 10) : new Date().toISOString().substring(0, 10),
          preferredTimeSlot: vw.preferredTimeSlot || 'morning',
          numberOfVisitors: vw.numberOfVisitors || 1,
          message: vw.message || null,
          status: vw.status || 'pending',
          landlordNotes: vw.landlordNotes || null,
          createdAt: vw.createdAt ? new Date(vw.createdAt) : new Date(),
          updatedAt: vw.updatedAt ? new Date(vw.updatedAt) : new Date(),
        }).onConflictDoNothing();
        result.viewings++;
      } else {
        // Preserved in audit events so historical viewing record is never lost
        const vwTombUuid = deterministicUuid('vassgo:event', vw.id);
        await targetDb.insert(schema.auditEvents).values({
          id: vwTombUuid,
          entityType: 'viewing_tombstone',
          entityId: vw.id,
          actor: vw.tenantName || 'Tenant',
          action: 'viewing_archived_deleted_property',
          payload: vw,
          createdAt: vw.createdAt ? new Date(vw.createdAt) : new Date(),
        }).onConflictDoNothing();
        result.viewings++;
      }
    }

    // 11. Deleted Listing Tombstones
    for (const dl of data.deletedListings || []) {
      const dlUuid = deterministicUuid('vassgo:tombstone', dl.propertyId || dl.id || JSON.stringify(dl));
      await targetDb.insert(schema.auditEvents).values({
        id: dlUuid,
        entityType: 'property_tombstone',
        entityId: dl.propertyId || 'unknown',
        actor: dl.deletedBy || 'System',
        action: 'listing_deleted',
        payload: dl,
        createdAt: dl.deletedAt ? new Date(dl.deletedAt) : new Date(),
      }).onConflictDoNothing();
      result.deletedListings++;
    }

    // Record audit event for migration
    await targetDb.insert(schema.auditEvents).values({
      entityType: 'migration',
      entityId: 'legacy_json_import',
      actor: 'migration_tool',
      action: options.isDryRun ? 'dry_run_simulation' : 'import_complete',
      payload: {
        source: filePath,
        timestamp: new Date().toISOString(),
        counts: result,
      },
    });
  };

  if (options.isDryRun) {
    try {
      await db.transaction(async (tx: any) => {
        await executeMigration(tx);
        throw new Error('ROLLBACK_DRY_RUN');
      });
    } catch (err: any) {
      if (err.message === 'ROLLBACK_DRY_RUN') {
        console.log('✅ Simulation verified all relational constraints and SQL operations. Rolled back cleanly.');
      } else {
        throw err;
      }
    }
  } else {
    await db.transaction(async (tx: any) => {
      await executeMigration(tx);
    });
  }

  console.log(`\n======================================================`);
  console.log(`📊 IMPORT SUMMARY (${options.isDryRun ? 'DRY-RUN SIMULATION' : 'COMMITTED TO DATABASE'})`);
  console.log(`======================================================`);
  console.log(`- Users:                  ${result.users}`);
  console.log(`- User Roles:             ${result.userRoles}`);
  console.log(`- Properties:             ${result.properties}`);
  console.log(`- Property Addresses:     ${result.propertyAddresses}`);
  console.log(`- Property Details:       ${result.propertyDetails}`);
  console.log(`- Property Terms:         ${result.propertyTerms}`);
  console.log(`- Property Media:         ${result.propertyMedia}`);
  console.log(`- Property Cover Media:   ${result.propertyCoverMedia}`);
  console.log(`- Property Aliases:       ${result.aliases}`);
  console.log(`- Verification Documents: ${result.verificationDocuments}`);
  console.log(`- Status History Events:  ${result.statusHistory}`);
  console.log(`- Callback Requests:      ${result.callbacks}`);
  console.log(`- Callback Events:        ${result.callbackEvents}`);
  console.log(`- Listing Drafts:         ${result.drafts}`);
  console.log(`- Notifications:          ${result.notifications}`);
  console.log(`- Favorites:              ${result.favorites}`);
  console.log(`- Document Access Logs:   ${result.documentAccessLogs}`);
  console.log(`- Enquiries:              ${result.enquiries}`);
  console.log(`- Viewings:               ${result.viewings}`);
  console.log(`- Deleted Listing Tombs:  ${result.deletedListings}`);
  console.log(`======================================================\n`);

  return result;
}

export async function runImport(options?: {
  dryRun?: boolean;
  verbose?: boolean;
  connectionString?: string;
  customPath?: string;
}): Promise<ImportResult> {
  if (options?.connectionString) {
    process.env.DATABASE_URL = options.connectionString;
    process.env.PC_ALLOW_REMOTE_CONNECTIONS = 'true';
    process.env.PC_ENV = 'production';
    await closeDb();
  }
  return await executeImport({
    isDryRun: options?.dryRun ?? false,
    customPath: options?.customPath,
    connectionString: options?.connectionString,
  });
}

// CLI Entrypoint
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'inspect';

  try {
    if (command === 'inspect' || command === 'legacy:inspect') {
      await inspectLegacyData();
    } else if (command === 'dry-run' || command === 'legacy:import:dry-run') {
      await executeImport({ isDryRun: true });
    } else if (command === 'run' || command === 'legacy:import:local') {
      await executeImport({ isDryRun: false });
    } else {
      console.log(`Unknown command "${command}". Available commands: inspect, dry-run, run`);
    }
  } catch (err: any) {
    console.error('Fatal error during migration execution:', err);
    process.exit(1);
  } finally {
    await closeDb();
  }
}

if (process.argv[1]?.includes('import-legacy-json')) {
  main();
}
