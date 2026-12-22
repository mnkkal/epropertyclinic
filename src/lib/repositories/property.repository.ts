import { getDb, schema } from '../db/client';
import { matchUser } from './utils';
import { eq, or, sql, desc, asc, and } from 'drizzle-orm';
import {
  Property,
  SearchFilters,
  ListingAuditEvent,
  ListingSuspension,
  DeletedListingRecord,
} from '@/types';
import {
  ModerationAction,
  buildAuditEvent,
  buildSuspension,
  checkTransition,
  effectiveListingStatus,
  findDuplicateMatches,
  readAuditHistory,
  reconcileSuspension,
  validateDeletion,
  validateRejection,
  validateSuspension,
  DuplicateMatch,
} from '@/lib/listing-moderation';

export type ModerationOutcome =
  | { ok: true; property: Property; message: string }
  | { ok: false; httpStatus: number; field?: string; error: string };
import crypto from 'node:crypto';
import { isValidNagpurPincode } from '@/lib/property-validation';

function deterministicUuid(namespace: string, input: string): string {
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

function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function matchProperty(idOrCode: string) {
  if (isUuid(idOrCode)) {
    return or(eq(schema.properties.id, idOrCode), eq(schema.properties.listingCode, idOrCode));
  }
  return eq(schema.properties.listingCode, idOrCode);
}

const JAIPUR_CITY_ID = '00000000-0000-0000-0000-000000000001';
const NAGPUR_CITY_ID = deterministicUuid('vassgo:city', 'nagpur');

async function resolveLocation(tx: any, locality: string, pincode: string) {
  if (isValidNagpurPincode(pincode)) {
    await tx.insert(schema.cities).values({
      id: NAGPUR_CITY_ID, name: 'Nagpur', slug: 'nagpur', state: 'Maharashtra',
    }).onConflictDoNothing();
    const [nagpur] = await tx.select({ id: schema.cities.id }).from(schema.cities)
      .where(eq(schema.cities.slug, 'nagpur')).limit(1);
    return findLocality(tx, nagpur.id, locality, pincode, 'Maharashtra');
  }
  return findLocality(tx, JAIPUR_CITY_ID, locality, pincode, 'Rajasthan');
}

async function findLocality(tx: any, cityId: string, locality: string, pincode: string, state: string) {
  const slug = slugify(locality) || deterministicUuid('vassgo:locality-slug', locality);
  await tx.insert(schema.localities).values({
    id: deterministicUuid('vassgo:locality', cityId + ':' + slug),
    cityId, name: locality, slug, pincodes: [pincode],
  }).onConflictDoNothing();
  const [row] = await tx.select({ id: schema.localities.id }).from(schema.localities)
    .where(and(eq(schema.localities.cityId, cityId), eq(schema.localities.slug, slug))).limit(1);
  return { cityId, localityId: row.id, state };
}

async function writePropertyPhotos(tx: any, propUuid: string, landlordUuid: string, images: string[]) {
  let order = 0;
  let coverAssetId: string | null = null;
  for (const imgUrl of new Set(images)) {
    const assetUuid = deterministicUuid('vassgo:asset', `${propUuid}:${imgUrl}`);
    await tx.insert(schema.mediaAssets).values({
      id: assetUuid,
      ownerId: landlordUuid,
      purpose: 'property_photo',
      visibility: 'public',
      filename: 'photo.jpg',
      mimeType: 'image/jpeg',
      byteSize: 100000,
      lifecycleState: 'ready',
    }).onConflictDoNothing();

    const [location] = await tx.select({ id: schema.assetLocations.id })
      .from(schema.assetLocations)
      .where(eq(schema.assetLocations.assetId, assetUuid))
      .limit(1);
    if (!location) {
      await tx.insert(schema.assetLocations).values({
        assetId: assetUuid,
        provider: 'local',
        storageKey: imgUrl,
        publicId: imgUrl,
        isPrimary: true,
      });
    }

    await tx.insert(schema.propertyMedia).values({
      propertyId: propUuid,
      assetId: assetUuid,
      sortOrder: order,
      roomLabel: order === 0 ? 'Living Room' : `Photo ${order + 1}`,
    }).onConflictDoNothing({
      target: [schema.propertyMedia.propertyId, schema.propertyMedia.assetId],
    });

    if (order === 0) coverAssetId = assetUuid;
    order++;
  }

  if (coverAssetId) {
    await tx.insert(schema.propertyCoverMedia).values({
      propertyId: propUuid,
      assetId: coverAssetId,
    }).onConflictDoNothing();
  }
}

export class PropertyRepository {
  private async mapPropertyDto(propRow: any): Promise<Property> {
    const db = await getDb();
    const propId = propRow.id;

    // Load 1-to-1 components
    const address = (await db.select().from(schema.propertyAddresses).where(eq(schema.propertyAddresses.propertyId, propId)).limit(1))[0];
    const details = (await db.select().from(schema.propertyDetails).where(eq(schema.propertyDetails.propertyId, propId)).limit(1))[0];
    const terms = (await db.select().from(schema.propertyTerms).where(eq(schema.propertyTerms.propertyId, propId)).limit(1))[0];

    const nagpurPincode = isValidNagpurPincode(address?.pincode);
    const [city] = address ? await db.select({ name: schema.cities.name })
      .from(schema.cities).where(eq(schema.cities.id, address.cityId)).limit(1) : [];
    const cityName = nagpurPincode ? 'Nagpur' : city?.name || 'Jaipur';

    // Load locality name
    let localityName = 'Vaishali Nagar';
    if (address?.localityId) {
      const loc = (await db.select().from(schema.localities).where(eq(schema.localities.id, address.localityId)).limit(1))[0];
      if (loc) localityName = loc.name;
    }

    // Load landlord
    const landlord = (await db.select().from(schema.users).where(eq(schema.users.id, propRow.landlordId)).limit(1))[0];

    // Load media ordered by sort_order
    const mediaRows = await db
      .select({
        assetId: schema.propertyMedia.assetId,
        sortOrder: schema.propertyMedia.sortOrder,
        storageKey: schema.assetLocations.storageKey,
      })
      .from(schema.propertyMedia)
      .leftJoin(schema.assetLocations, eq(schema.assetLocations.assetId, schema.propertyMedia.assetId))
      .where(eq(schema.propertyMedia.propertyId, propId))
      .orderBy(asc(schema.propertyMedia.sortOrder));

    // Deduplicate: assetLocations can have multiple rows per assetId (e.g. thumb/CDN/local).
    // Ensure each uploaded photo appears exactly once in the property listing.
    const seenAssetIds = new Set<string>();
    const seenStorageKeys = new Set<string>();
    const images: string[] = [];

    for (const m of mediaRows) {
      if (m.storageKey && !seenAssetIds.has(m.assetId) && !seenStorageKeys.has(m.storageKey)) {
        seenAssetIds.add(m.assetId);
        seenStorageKeys.add(m.storageKey);
        images.push(m.storageKey);
      }
    }

    // Load amenities
    const amenityRows = await db
      .select({ name: schema.amenities.name })
      .from(schema.propertyAmenities)
      .innerJoin(schema.amenities, eq(schema.amenities.id, schema.propertyAmenities.amenityId))
      .where(eq(schema.propertyAmenities.propertyId, propId));

    const amenitiesList = amenityRows.map((a: any) => a.name);

    // Load verification docs
    const verifDocs = await db
      .select()
      .from(schema.verificationDocuments)
      .where(eq(schema.verificationDocuments.propertyId, propId));

    const idDoc = verifDocs.find((d: any) => d.attachmentRole === 'identity_doc');
    const ownDoc = verifDocs.find((d: any) => d.attachmentRole === 'ownership_doc');

    // Load status history
    const historyRows = await db
      .select()
      .from(schema.propertyStatusHistory)
      .where(eq(schema.propertyStatusHistory.propertyId, propId))
      .orderBy(asc(schema.propertyStatusHistory.at));

    const auditHistory: ListingAuditEvent[] = historyRows.map((h: any) => ({
      id: h.id,
      at: h.at ? new Date(h.at).toISOString() : new Date().toISOString(),
      actor: h.actorName,
      type: 'moderated',
      toStatus: h.toStatus as any,
      fromStatus: h.fromStatus as any,
      reasonCode: h.reasonCode || undefined,
      reasonLabel: h.reasonLabel || undefined,
      description: h.description || undefined,
    }));

    // Active suspension
    const suspensionRow = (await db
      .select()
      .from(schema.propertySuspensions)
      .where(and(eq(schema.propertySuspensions.propertyId, propId), eq(schema.propertySuspensions.isActive, true)))
      .limit(1))[0];

    const suspension: ListingSuspension | undefined = suspensionRow ? {
      reasonCode: suspensionRow.reasonCode as any,
      reasonLabel: suspensionRow.reasonLabel,
      description: suspensionRow.description,
      from: suspensionRow.fromDate ? new Date(suspensionRow.fromDate).toISOString() : new Date().toISOString(),
      until: suspensionRow.untilDate ? new Date(suspensionRow.untilDate).toISOString() : null,
      restoreStatus: suspensionRow.restoreStatus as any,
      presetId: suspensionRow.presetId || 'custom',
      suspendedBy: suspensionRow.suspendedBy || 'Property Clinic Admin',
      suspendedAt: suspensionRow.suspendedAt ? new Date(suspensionRow.suspendedAt).toISOString() : new Date().toISOString(),
    } : undefined;

    return {
      id: propRow.listingCode || propRow.id,
      title: propRow.title,
      description: propRow.description,
      propertyType: (details?.propertyType || 'Apartment') as any,
      bhk: details?.bhk ?? 1,
      bhkLabel: `${details?.bhk ?? 1} BHK`,
      bathrooms: details?.bathrooms ?? 1,
      balconies: details?.balconies ?? 0,
      carpetArea: Number(details?.carpetArea ?? 500),
      superArea: details?.superArea ? Number(details.superArea) : undefined,
      floor: details?.floor ?? 1,
      totalFloors: details?.totalFloors ?? 1,
      facing: details?.facing || undefined,
      address: address?.fullAddress || '',
      locality: localityName,
      city: cityName,
      pincode: address?.pincode || '302001',
      state: nagpurPincode ? 'Maharashtra' : address?.state || 'Rajasthan',
      landmark: address?.landmark || undefined,
      lat: address?.latitude ? Number(address.latitude) : 26.9124,
      lng: address?.longitude ? Number(address.longitude) : 75.7873,
      rent: Number(terms?.rent || 10000),
      deposit: terms?.depositAmount != null ? Number(terms.depositAmount) : Number(terms?.rent || 10000),
      maintenanceCharges: terms?.maintenanceAmount ? Number(terms.maintenanceAmount) : 0,
      waterCharges: terms?.waterType || 'Included',
      electricityCharges: terms?.electricityType || 'As per meter',
      negotiable: terms?.negotiable ?? false,
      furnishing: (details?.furnishing || 'Unfurnished') as any,
      amenities: amenitiesList,
      parking: (details?.parking || 'None') as any,
      preferredTenants: terms?.preferredTenants || 'Any',
      availableFrom: terms?.availableFrom ? String(terms.availableFrom).substring(0, 10) : new Date().toISOString().substring(0, 10),
      ageOfPropertyYears: details?.ageOfPropertyYears ?? 0,
      images,
      videoUrl: propRow.videoUrl ?? undefined,
      landlordId: landlord?.legacyId || landlord?.id || propRow.landlordId,
      landlordName: landlord?.name || 'Owner',
      landlordPhone: landlord?.phone || '',
      landlordEmail: landlord?.email || undefined,
      landlordVerified: propRow.landlordVerified,
      isLifetimeFree: landlord?.isLifetimeFree ?? false,
      isOwner: propRow.isOwner,
      status: propRow.status as any,
      verifiedProperty: propRow.verifiedProperty,
      featured: propRow.featured,
      rejectionReason: propRow.rejectionReason || undefined,
      rejectionReasonCode: propRow.rejectionReasonCode as any,
      suspension,
      views: propRow.viewsCount,
      enquiriesCount: propRow.enquiriesCount,
      reviewsCount: propRow.reviewsCount,
      rating: Number(propRow.rating || 0),
      isAvailable: propRow.isAvailable,
      lastAvailabilityConfirmedAt: propRow.lastAvailabilityConfirmedAt ? new Date(propRow.lastAvailabilityConfirmedAt).toISOString() : undefined,
      inquiriesPaused: propRow.inquiriesPaused,
      inquiriesPausedReason: propRow.inquiriesPausedReason || undefined,
      createdAt: propRow.createdAt ? new Date(propRow.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: propRow.updatedAt ? new Date(propRow.updatedAt).toISOString() : new Date().toISOString(),
      auditHistory,
      verification: propRow.verification ?? ((idDoc || ownDoc) ? {
        identityDocType: idDoc?.docType || '',
        identityDocOtherName: idDoc?.docOtherName || '',
        identityDoc: idDoc?.legacyHandle ? {
          id: idDoc.legacyHandle,
          name: 'identity.pdf',
          originalName: 'identity.pdf',
          mimeType: 'application/pdf',
          size: 50000,
          uploadedAt: idDoc.createdAt ? new Date(idDoc.createdAt).toISOString() : new Date().toISOString(),
        } : undefined,
        ownershipDocType: ownDoc?.docType || '',
        ownershipDocOtherName: ownDoc?.docOtherName || '',
        ownershipDoc: ownDoc?.legacyHandle ? {
          id: ownDoc.legacyHandle,
          name: 'ownership.pdf',
          originalName: 'ownership.pdf',
          mimeType: 'application/pdf',
          size: 50000,
          uploadedAt: ownDoc.createdAt ? new Date(ownDoc.createdAt).toISOString() : new Date().toISOString(),
        } : undefined,
        identitySkipReason: idDoc?.skipReason || '',
        identitySkipReasonOther: idDoc?.skipReasonOther || '',
        addressSkipReason: ownDoc?.skipReason || '',
        addressSkipReasonOther: ownDoc?.skipReasonOther || '',
      } : undefined),
    };
  }

  public async getProperties(filters?: (SearchFilters & { status?: string }), allowAllStatuses: boolean = false): Promise<Property[]> {
    const db = await getDb();
    let query = db.select().from(schema.properties);

    const conditions = [];

    if (!allowAllStatuses) {
      if (filters?.status) {
        conditions.push(eq(schema.properties.status, filters.status));
      } else {
        conditions.push(eq(schema.properties.status, 'approved'));
      }
    } else if (filters?.status) {
      conditions.push(eq(schema.properties.status, filters.status));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(schema.properties.createdAt));
    const results: Property[] = [];

    for (const r of rows) {
      const dto = await this.mapPropertyDto(r);

      // Filter checks across relational attributes
      if (filters?.query && filters.query.trim()) {
        const q = filters.query.trim().toLowerCase();
        const hay = `${dto.id} ${dto.title} ${dto.locality} ${dto.address} ${dto.landmark || ''} ${dto.propertyType} ${dto.bhkLabel} ${dto.description}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (filters?.locality) {
        const targetLoc = filters.locality.trim().toLowerCase();
        if (!dto.locality.toLowerCase().includes(targetLoc)) continue;
      }
      if (filters?.bhk !== undefined && filters.bhk !== '') {
        const bhkNum = parseInt(String(filters.bhk), 10);
        if (!isNaN(bhkNum)) {
          if (bhkNum === 0) {
            const isSmallUnit =
              dto.bhk === 0 ||
              dto.propertyType === 'Single Room' ||
              dto.propertyType === '1 RK / Studio' ||
              dto.propertyType === 'PG / Co-living';
            if (!isSmallUnit) continue;
          } else if (bhkNum >= 4) {
            if (dto.bhk < 4) continue;
          } else if (dto.bhk !== bhkNum) {
            continue;
          }
        }
      }
      if (filters?.bathrooms !== undefined && filters.bathrooms !== '') {
        const minBaths = parseInt(String(filters.bathrooms), 10);
        if (!isNaN(minBaths) && dto.bathrooms < minBaths) {
          continue;
        }
      }
      if (filters?.minPrice !== undefined && dto.rent < filters.minPrice) {
        continue;
      }
      if (filters?.maxPrice !== undefined && dto.rent > filters.maxPrice) {
        continue;
      }
      if (filters?.propertyType && dto.propertyType.toLowerCase() !== filters.propertyType.toLowerCase()) {
        continue;
      }
      if (filters?.furnishing && dto.furnishing.toLowerCase() !== filters.furnishing.toLowerCase()) {
        continue;
      }
      if (filters?.parking && filters.parking.trim()) {
        const pFilter = filters.parking.trim().toLowerCase();
        const dtoPark = (dto.parking || '').toLowerCase();
        if (pFilter !== 'any' && !dtoPark.includes(pFilter)) {
          if (!(pFilter === 'car' && (dtoPark.includes('both') || dtoPark.includes('covered')))) {
            continue;
          }
        }
      }
      if (filters?.verifiedOnly && !dto.verifiedProperty && !dto.landlordVerified) {
        continue;
      }
      if (filters?.featuredOnly && !dto.featured) {
        continue;
      }
      if (filters?.amenities && filters.amenities.length > 0) {
        const propAmenities = (dto.amenities || []).map((a) => a.toLowerCase());
        const hasAll = filters.amenities.every((reqAm) => {
          const clean = reqAm.trim().toLowerCase();
          return !clean || propAmenities.some((pa) => pa.includes(clean));
        });
        if (!hasAll) continue;
      }

      results.push(dto);
    }

    if (filters?.sortBy === 'price_asc') {
      results.sort((a, b) => a.rent - b.rent);
    } else if (filters?.sortBy === 'price_desc') {
      results.sort((a, b) => b.rent - a.rent);
    } else if (filters?.sortBy === 'rating') {
      results.sort((a, b) => b.rating - a.rating);
    } else if (filters?.sortBy === 'area') {
      results.sort((a, b) => b.carpetArea - a.carpetArea);
    } else if (filters?.sortBy === 'newest') {
      results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return results;
  }

  public async getPropertyById(idOrSlugOrAlias: string): Promise<Property | null> {
    if (!idOrSlugOrAlias) return null;
    const db = await getDb();

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlugOrAlias);

    // 1. Direct match on listingCode, slug, or internal UUID (if valid format)
    const directConditions = [
      eq(schema.properties.listingCode, idOrSlugOrAlias),
      eq(schema.properties.slug, idOrSlugOrAlias),
    ];
    if (isUuid) {
      directConditions.push(eq(schema.properties.id, idOrSlugOrAlias));
    }

    let rows = await db
      .select()
      .from(schema.properties)
      .where(or(...directConditions))
      .limit(1);

    // 2. If not found, lookup via alias table (supports historical IDs like prop-*, VSG-JPR-*)
    if (rows.length === 0) {
      const aliasMatch = await db
        .select({ propertyId: schema.propertyIdAliases.propertyId })
        .from(schema.propertyIdAliases)
        .where(eq(schema.propertyIdAliases.legacyId, idOrSlugOrAlias))
        .limit(1);

      if (aliasMatch.length > 0) {
        rows = await db
          .select()
          .from(schema.properties)
          .where(eq(schema.properties.id, aliasMatch[0].propertyId))
          .limit(1);
      }
    }

    if (rows.length === 0) return null;
    return await this.mapPropertyDto(rows[0]);
  }

  public async getPropertiesByLandlord(landlordId: string): Promise<Property[]> {
    if (!landlordId) return [];
    const db = await getDb();

    // Resolve landlord UUID
    const userRow = (await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(matchUser(landlordId))
      .limit(1))[0];

    const targetLandlordId = userRow?.id || landlordId;

    const rows = await db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.landlordId, targetLandlordId))
      .orderBy(desc(schema.properties.createdAt));

    const results: Property[] = [];
    for (const r of rows) {
      results.push(await this.mapPropertyDto(r));
    }
    return results;
  }

  public async getPropertyBySubmissionKey(submissionKey: string, landlordId: string): Promise<Property | undefined> {
    const list = await this.getPropertiesByLandlord(landlordId);
    return list.find((p: any) => p.submissionKey === submissionKey);
  }

  public async createProperty(
    propertyData: Omit<Property, 'id' | 'createdAt' | 'updatedAt' | 'views' | 'enquiriesCount' | 'rating' | 'reviewsCount'>
  ): Promise<Property> {
    const db = await getDb();

    // Resolve Landlord UUID
    const userRow = (await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(matchUser(propertyData.landlordId))
      .limit(1))[0];

    const landlordUuid = userRow?.id || propertyData.landlordId;

    // Generate listing code: find highest numeric suffix currently in properties to guarantee zero collisions
    const maxRow = await db.execute(sql`
      SELECT COALESCE(MAX(SUBSTRING(listing_code FROM '[0-9]+')::int), 1025) as max_num 
      FROM app.properties;
    `);
    const highestNum = Number(maxRow.rows?.[0]?.max_num || 1025);
    const nextNum = Math.max(1026, highestNum + 1);
    const listingCode = `VSG-JPR-${nextNum}`;
    const propUuid = deterministicUuid('vassgo:property', listingCode);
    const slug = `${slugify(propertyData.title || 'property')}-${listingCode.toLowerCase()}`;

    await db.transaction(async (tx: any) => {
      // 1. Properties
      await tx.insert(schema.properties).values({
        id: propUuid,
        listingCode,
        slug,
        landlordId: landlordUuid,
        title: propertyData.title,
        description: propertyData.description || '',
        verification: propertyData.verification,
        videoUrl: propertyData.videoUrl,
        status: propertyData.status || 'pending',
        isOwner: propertyData.isOwner ?? true,
        landlordVerified: propertyData.landlordVerified ?? false,
        verifiedProperty: propertyData.verifiedProperty ?? false,
        featured: propertyData.featured ?? false,
        version: 1,
      });

      // 2. Aliases
      await tx.insert(schema.propertyIdAliases).values({
        legacyId: listingCode,
        propertyId: propUuid,
        source: 'runtime_creation',
      });

      const pincode = propertyData.pincode || '302001';
      const location = await resolveLocation(tx, propertyData.locality?.trim() || 'Vaishali Nagar', pincode);

      // 3. Address
      await tx.insert(schema.propertyAddresses).values({
        propertyId: propUuid,
        fullAddress: propertyData.address || '',
        ...location,
        pincode,
        landmark: propertyData.landmark || null,
        latitude: propertyData.lat ? String(propertyData.lat) : null,
        longitude: propertyData.lng ? String(propertyData.lng) : null,
      });

      // 4. Details
      await tx.insert(schema.propertyDetails).values({
        propertyId: propUuid,
        propertyType: propertyData.propertyType || 'Apartment',
        bhk: propertyData.bhk ?? 1,
        bathrooms: propertyData.bathrooms ?? 1,
        balconies: propertyData.balconies ?? 0,
        carpetArea: String(propertyData.carpetArea ?? 500),
        superArea: propertyData.superArea ? String(propertyData.superArea) : null,
        floor: propertyData.floor ?? 1,
        totalFloors: propertyData.totalFloors ?? 1,
        facing: propertyData.facing || null,
        furnishing: propertyData.furnishing || 'Unfurnished',
        parking: propertyData.parking || 'None',
        ageOfPropertyYears: propertyData.ageOfPropertyYears ?? 0,
      });

      // 5. Terms
      await tx.insert(schema.propertyTerms).values({
        propertyId: propUuid,
        rent: String(propertyData.rent || 10000),
        depositType: propertyData.deposit != null ? 'Fixed' : '1 Month',
        depositAmount: propertyData.deposit != null ? String(propertyData.deposit) : null,
        maintenanceType: propertyData.maintenanceCharges ? 'Fixed' : 'Included in rent',
        maintenanceAmount: propertyData.maintenanceCharges ? String(propertyData.maintenanceCharges) : null,
        waterType: propertyData.waterCharges || 'Included',
        electricityType: propertyData.electricityCharges || 'As per meter',
        negotiable: propertyData.negotiable ?? false,
        preferredTenants: propertyData.preferredTenants || 'Any',
        availableFrom: propertyData.availableFrom ? propertyData.availableFrom.substring(0, 10) : new Date().toISOString().substring(0, 10),
      });

      await writePropertyPhotos(tx, propUuid, landlordUuid, propertyData.images ?? []);

      // Initial audit event
      await tx.insert(schema.propertyStatusHistory).values({
        propertyId: propUuid,
        actorName: propertyData.landlordName || 'Owner',
        toStatus: propertyData.status || 'pending',
        at: new Date(),
      });
    });

    return (await this.getPropertyById(listingCode))!;
  }

  public async updateProperty(id: string, updates: Partial<Property>): Promise<Property | null> {
    const existing = await this.getPropertyById(id);
    if (!existing) return null;

    const db = await getDb();
    const propRow = (await db
      .select()
      .from(schema.properties)
      .where(matchProperty(existing.id))
      .limit(1))[0];

    if (!propRow) return null;
    const propId = propRow.id;

    await db.transaction(async (tx: any) => {
      const patch = {
        version: sql`${schema.properties.version} + 1`,
        updatedAt: new Date(),
        title: updates.title,
        description: updates.description,
        verification: updates.verification,
        videoUrl: updates.videoUrl === undefined ? undefined : updates.videoUrl || null,
        status: updates.status,
        isAvailable: updates.isAvailable,
        rejectionReason: updates.rejectionReason,
        rejectionReasonCode: updates.rejectionReasonCode,
      };

      await tx.update(schema.properties).set(patch).where(eq(schema.properties.id, propId));

      if (updates.images !== undefined) {
        await tx.delete(schema.propertyCoverMedia).where(eq(schema.propertyCoverMedia.propertyId, propId));
        await tx.delete(schema.propertyMedia).where(eq(schema.propertyMedia.propertyId, propId));
        await writePropertyPhotos(tx, propId, propRow.landlordId, updates.images);
      }

      const details = {
        propertyType: updates.propertyType, bhk: updates.bhk, bathrooms: updates.bathrooms,
        carpetArea: updates.carpetArea === undefined ? undefined : String(updates.carpetArea),
        furnishing: updates.furnishing, floor: updates.floor, totalFloors: updates.totalFloors,
        balconies: updates.balconies, facing: updates.facing, parking: updates.parking,
      };
      if (Object.values(details).some((value) => value !== undefined)) {
        await tx.update(schema.propertyDetails).set(details).where(eq(schema.propertyDetails.propertyId, propId));
      }

      if (updates.address !== undefined || updates.locality !== undefined || updates.pincode !== undefined || updates.landmark !== undefined) {
        const pincode = updates.pincode ?? existing.pincode;
        const location = updates.locality !== undefined || updates.pincode !== undefined
          ? await resolveLocation(tx, updates.locality ?? existing.locality, pincode)
          : {};
        await tx.update(schema.propertyAddresses).set({
          ...location, pincode: updates.pincode, fullAddress: updates.address, landmark: updates.landmark,
        }).where(eq(schema.propertyAddresses.propertyId, propId));
      }

      // Update terms if provided
      if (updates.rent !== undefined || updates.deposit !== undefined || updates.maintenanceCharges !== undefined || updates.preferredTenants !== undefined) {
        await tx.update(schema.propertyTerms).set({
          rent: updates.rent !== undefined ? String(updates.rent) : undefined,
          preferredTenants: updates.preferredTenants,
          depositType: updates.deposit === undefined ? undefined : 'Fixed',
          depositAmount: updates.deposit !== undefined ? String(updates.deposit) : undefined,
          maintenanceAmount: updates.maintenanceCharges !== undefined ? String(updates.maintenanceCharges) : undefined,
          updatedAt: new Date(),
        }).where(eq(schema.propertyTerms.propertyId, propId));
      }
    });

    return await this.getPropertyById(propId);
  }

  public async moderateProperty(params: {
    id: string;
    action: ModerationAction;
    actor: string;
    payload?: Record<string, unknown>;
  }): Promise<ModerationOutcome> {
    const existing = await this.getPropertyById(params.id);
    if (!existing) {
      return { ok: false, httpStatus: 404, error: 'Listing not found' };
    }

    const db = await getDb();
    const propRow = (await db
      .select()
      .from(schema.properties)
      .where(matchProperty(params.id))
      .limit(1))[0];

    const propId = propRow.id;

    if (params.action === 'approve') {
      await db.update(schema.properties).set({
        status: 'approved',
        landlordVerified: true,
        verifiedProperty: true,
        rejectionReason: null,
        rejectionReasonCode: null,
        version: propRow.version + 1,
        updatedAt: new Date(),
      }).where(eq(schema.properties.id, propId));

      await db.insert(schema.propertyStatusHistory).values({
        propertyId: propId,
        actorName: params.actor,
        fromStatus: propRow.status,
        toStatus: 'approved',
        at: new Date(),
      });

      return {
        ok: true,
        property: (await this.getPropertyById(propId))!,
        message: 'Listing approved successfully',
      };
    } else if (params.action === 'reject') {
      const code = (params.payload?.reasonCode as any) || 'OTHER';
      const reason = (params.payload?.customReason as string) || 'Listing rejected during moderation';

      await db.update(schema.properties).set({
        status: 'rejected',
        rejectionReason: reason,
        rejectionReasonCode: code,
        version: propRow.version + 1,
        updatedAt: new Date(),
      }).where(eq(schema.properties.id, propId));

      await db.insert(schema.propertyStatusHistory).values({
        propertyId: propId,
        actorName: params.actor,
        fromStatus: propRow.status,
        toStatus: 'rejected',
        reasonCode: code,
        description: reason,
        at: new Date(),
      });

      return {
        ok: true,
        property: (await this.getPropertyById(propId))!,
        message: 'Listing rejected',
      };
    }

    return { ok: true, property: existing, message: 'Status updated' };
  }

  public async confirmPropertyAvailability(id: string, isAvailable: boolean = true): Promise<Property | null> {
    const db = await getDb();
    const propRow = (await db
      .select({ id: schema.properties.id })
      .from(schema.properties)
      .where(matchProperty(id))
      .limit(1))[0];

    if (!propRow) return null;

    await db.update(schema.properties).set({
      isAvailable,
      lastAvailabilityConfirmedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(schema.properties.id, propRow.id));

    return await this.getPropertyById(propRow.id);
  }

  public async incrementViews(id: string): Promise<void> {
    const db = await getDb();
    await db
      .update(schema.properties)
      .set({
        viewsCount: sql`${schema.properties.viewsCount} + 1`,
      })
      .where(matchProperty(id));
  }

  public async deleteProperty(id: string): Promise<boolean> {
    const db = await getDb();
    const deleted = await db
      .delete(schema.properties)
      .where(matchProperty(id))
      .returning({ id: schema.properties.id });

    return deleted.length > 0;
  }

  public async permanentlyDeleteProperty(params: {
    id: string;
    actor: string;
    reasonCode: unknown;
    description: unknown;
    confirmation: unknown;
  }): Promise<
    | { ok: true; success: true; message: string; record?: DeletedListingRecord }
    | { ok: false; success: false; httpStatus: number; field?: string; error: string; record?: DeletedListingRecord }
  > {
    const existing = await this.getPropertyById(params.id);
    if (!existing) {
      return { ok: false, success: false, httpStatus: 404, error: 'Property not found.' };
    }

    const validated = validateDeletion({
      reasonCode: params.reasonCode,
      description: params.description,
      confirmation: params.confirmation,
    });
    if (!validated.ok) {
      return { ok: false, success: false, httpStatus: 400, field: validated.field, error: validated.error };
    }

    const db = await getDb();
    const propRow = (await db
      .select({ id: schema.properties.id, listingCode: schema.properties.listingCode })
      .from(schema.properties)
      .where(matchProperty(params.id))
      .limit(1))[0];

    // Record audit tombstone in app.audit_events
    await db.insert(schema.auditEvents).values({
      entityType: 'property_tombstone',
      entityId: propRow.listingCode,
      actor: params.actor,
      action: 'permanently_deleted',
      payload: {
        title: existing.title,
        landlordId: existing.landlordId,
        reasonCode: params.reasonCode,
        description: params.description,
        deletedAt: new Date().toISOString(),
      },
    });

    const record: DeletedListingRecord = {
      propertyId: propRow.listingCode,
      title: existing.title,
      locality: existing.locality,
      landlordId: existing.landlordId,
      landlordName: existing.landlordName,
      lastStatus: existing.status,
      reasonCode: params.reasonCode as any,
      reasonLabel: String(params.reasonCode || 'Other'),
      description: String(params.description || ''),
      deletedBy: params.actor,
      deletedAt: new Date().toISOString(),
      auditHistory: existing.auditHistory || [],
    };

    await this.deleteProperty(propRow.id);

    return {
      ok: true,
      success: true,
      message: 'Listing permanently deleted.',
      record,
    };
  }

  public async findPropertyDuplicates(id: string): Promise<DuplicateMatch[] | null> {
    const target = await this.getPropertyById(id);
    if (!target) return null;

    const all = await this.getProperties(undefined, true);
    return findDuplicateMatches(target, all);
  }
}

export const propertyRepository = new PropertyRepository();
