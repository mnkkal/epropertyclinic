import { getDb, schema } from '../db/client';
import { eq, desc, and } from 'drizzle-orm';
import { ViewingRequest } from '@/types';
import { matchProperty, matchUser, deterministicUuid } from './utils';

export class ViewingRepository {
  private async mapViewDto(row: any): Promise<ViewingRequest> {
    const db = await getDb();
    const prop = (await db.select({ listingCode: schema.properties.listingCode, title: schema.properties.title }).from(schema.properties).where(eq(schema.properties.id, row.propertyId)).limit(1))[0];
    const terms = (await db.select({ rent: schema.propertyTerms.rent }).from(schema.propertyTerms).where(eq(schema.propertyTerms.propertyId, row.propertyId)).limit(1))[0];
    const landlord = (await db.select({ legacyId: schema.users.legacyId, name: schema.users.name, phone: schema.users.phone }).from(schema.users).where(eq(schema.users.id, row.landlordId)).limit(1))[0];
    const tenant = row.tenantId ? (await db.select({ legacyId: schema.users.legacyId }).from(schema.users).where(eq(schema.users.id, row.tenantId)).limit(1))[0] : null;

    const timeSlotLabel = row.preferredTimeSlot === 'morning'
      ? 'Morning (10:00 AM - 01:00 PM)'
      : row.preferredTimeSlot === 'afternoon'
      ? 'Afternoon (01:00 PM - 04:00 PM)'
      : 'Evening (04:00 PM - 07:00 PM)';

    return {
      id: row.id,
      propertyId: prop?.listingCode || row.propertyId,
      propertyTitle: prop?.title || 'Property',
      propertyLocality: 'Vaishali Nagar',
      propertyCity: 'Jaipur',
      propertyRent: Number(terms?.rent || 0),
      landlordId: landlord?.legacyId || row.landlordId,
      landlordName: landlord?.name || 'Landlord',
      landlordPhone: landlord?.phone || '',
      tenantId: tenant?.legacyId || row.tenantId || undefined,
      tenantName: row.tenantName,
      tenantPhone: row.tenantPhone,
      tenantEmail: row.tenantEmail || undefined,
      preferredDate: String(row.preferredDate),
      preferredTimeSlot: row.preferredTimeSlot as ViewingRequest['preferredTimeSlot'],
      timeSlotLabel,
      numberOfVisitors: row.numberOfVisitors,
      message: row.message || undefined,
      status: row.status as ViewingRequest['status'],
      landlordNotes: row.landlordNotes || undefined,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  public async createViewing(viewingData: Omit<ViewingRequest, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'propertyLocality' | 'propertyCity' | 'propertyRent' | 'landlordName' | 'landlordPhone' | 'timeSlotLabel'>): Promise<ViewingRequest> {
    const db = await getDb();

    // Resolve property UUID
    const propRow = (await db
      .select({ id: schema.properties.id, landlordId: schema.properties.landlordId })
      .from(schema.properties)
      .where(matchProperty(viewingData.propertyId))
      .limit(1))[0];

    const propId = propRow?.id || viewingData.propertyId;
    const landlordId = propRow?.landlordId || viewingData.landlordId;

    // Resolve tenant UUID if given
    let tenantUuid: string | null = null;
    if (viewingData.tenantId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(viewingData.tenantId)).limit(1))[0];
      tenantUuid = u?.id || null;
    }

    const viewId = `view-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const viewUuid = deterministicUuid('vassgo:viewing', viewId);

    const inserted = await db.insert(schema.viewings).values({
      id: viewUuid,
      propertyId: propId,
      landlordId: landlordId,
      tenantId: tenantUuid,
      tenantName: viewingData.tenantName,
      tenantPhone: viewingData.tenantPhone,
      tenantEmail: viewingData.tenantEmail || null,
      preferredDate: viewingData.preferredDate.substring(0, 10),
      preferredTimeSlot: viewingData.preferredTimeSlot,
      numberOfVisitors: viewingData.numberOfVisitors || 1,
      message: viewingData.message || null,
      status: 'pending',
    }).returning();

    return await this.mapViewDto(inserted[0]);
  }

  public async getViewings(filters?: { landlordId?: string; tenantId?: string; propertyId?: string }): Promise<ViewingRequest[]> {
    const db = await getDb();
    let query = db.select().from(schema.viewings);

    const conditions = [];
    if (filters?.landlordId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(filters.landlordId)).limit(1))[0];
      conditions.push(eq(schema.viewings.landlordId, u?.id || filters.landlordId));
    }
    if (filters?.tenantId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(filters.tenantId)).limit(1))[0];
      conditions.push(eq(schema.viewings.tenantId, u?.id || filters.tenantId));
    }
    if (filters?.propertyId) {
      const p = (await db.select({ id: schema.properties.id }).from(schema.properties).where(matchProperty(filters.propertyId)).limit(1))[0];
      conditions.push(eq(schema.viewings.propertyId, p?.id || filters.propertyId));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(schema.viewings.createdAt));
    const results: ViewingRequest[] = [];
    for (const r of rows) {
      results.push(await this.mapViewDto(r));
    }
    return results;
  }

  public async updateViewingStatus(
    id: string,
    status: ViewingRequest['status'],
    landlordNotes?: string
  ): Promise<ViewingRequest | null> {
    const db = await getDb();
    const patch: any = { status, updatedAt: new Date() };
    if (landlordNotes !== undefined) patch.landlordNotes = landlordNotes;

    const updated = await db
      .update(schema.viewings)
      .set(patch)
      .where(eq(schema.viewings.id, id))
      .returning();

    if (updated.length === 0) return null;
    return await this.mapViewDto(updated[0]);
  }
}

export const viewingRepository = new ViewingRepository();
