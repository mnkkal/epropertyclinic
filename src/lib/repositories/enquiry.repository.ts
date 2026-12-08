import { getDb, schema } from '../db/client';
import { eq, desc, and } from 'drizzle-orm';
import { Enquiry } from '@/types';
import { matchProperty, matchUser, deterministicUuid } from './utils';

export class EnquiryRepository {
  private async mapEnquiryDto(row: any): Promise<Enquiry> {
    const db = await getDb();
    const prop = (await db.select({ listingCode: schema.properties.listingCode, title: schema.properties.title }).from(schema.properties).where(eq(schema.properties.id, row.propertyId)).limit(1))[0];
    const terms = (await db.select({ rent: schema.propertyTerms.rent }).from(schema.propertyTerms).where(eq(schema.propertyTerms.propertyId, row.propertyId)).limit(1))[0];
    const landlord = (await db.select({ legacyId: schema.users.legacyId, name: schema.users.name, phone: schema.users.phone }).from(schema.users).where(eq(schema.users.id, row.landlordId)).limit(1))[0];
    const sender = row.senderId ? (await db.select({ legacyId: schema.users.legacyId }).from(schema.users).where(eq(schema.users.id, row.senderId)).limit(1))[0] : null;

    return {
      id: row.id,
      propertyId: prop?.listingCode || row.propertyId,
      propertyTitle: prop?.title || 'Property',
      propertyCity: 'Jaipur',
      propertyPrice: Number(terms?.rent || 0),
      landlordId: landlord?.legacyId || row.landlordId,
      landlordName: landlord?.name || 'Landlord',
      landlordPhone: landlord?.phone || '',
      senderId: sender?.legacyId || row.senderId || undefined,
      senderName: row.senderName,
      senderPhone: row.senderPhone,
      senderEmail: row.senderEmail || '',
      message: row.message,
      preferredMoveInDate: row.preferredMoveInDate ? String(row.preferredMoveInDate) : undefined,
      tenantsCount: row.tenantsCount || undefined,
      status: row.status as Enquiry['status'],
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    };
  }

  public async createEnquiry(enquiry: Omit<Enquiry, 'id' | 'createdAt' | 'status'>): Promise<Enquiry> {
    const db = await getDb();

    // Resolve property UUID
    const propRow = (await db
      .select({ id: schema.properties.id, landlordId: schema.properties.landlordId })
      .from(schema.properties)
      .where(matchProperty(enquiry.propertyId))
      .limit(1))[0];

    const propId = propRow?.id || enquiry.propertyId;
    const landlordId = propRow?.landlordId || enquiry.landlordId;

    // Resolve sender UUID if given
    let senderUuid: string | null = null;
    if (enquiry.senderId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(enquiry.senderId)).limit(1))[0];
      senderUuid = u?.id || null;
    }

    const enqId = `enq-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const enqUuid = deterministicUuid('vassgo:enquiry', enqId);

    const inserted = await db.insert(schema.enquiries).values({
      id: enqUuid,
      propertyId: propId,
      landlordId: landlordId,
      senderId: senderUuid,
      senderName: enquiry.senderName,
      senderPhone: enquiry.senderPhone,
      senderEmail: enquiry.senderEmail || null,
      message: enquiry.message,
      preferredMoveInDate: enquiry.preferredMoveInDate ? enquiry.preferredMoveInDate.substring(0, 10) : null,
      tenantsCount: enquiry.tenantsCount || null,
      status: 'new',
    }).returning();

    return await this.mapEnquiryDto(inserted[0]);
  }

  public async getEnquiries(landlordId?: string, senderId?: string): Promise<Enquiry[]> {
    const db = await getDb();
    let query = db.select().from(schema.enquiries);

    const conditions = [];
    if (landlordId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(landlordId)).limit(1))[0];
      conditions.push(eq(schema.enquiries.landlordId, u?.id || landlordId));
    }
    if (senderId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(senderId)).limit(1))[0];
      conditions.push(eq(schema.enquiries.senderId, u?.id || senderId));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(schema.enquiries.createdAt));
    const results: Enquiry[] = [];
    for (const r of rows) {
      results.push(await this.mapEnquiryDto(r));
    }
    return results;
  }

  public async getEnquiriesBySender(senderId: string): Promise<Enquiry[]> {
    return this.getEnquiries(undefined, senderId);
  }

  public async updateEnquiryStatus(id: string, status: Enquiry['status']): Promise<Enquiry | null> {
    const db = await getDb();
    const updated = await db
      .update(schema.enquiries)
      .set({ status, updatedAt: new Date() })
      .where(eq(schema.enquiries.id, id))
      .returning();

    if (updated.length === 0) return null;
    return await this.mapEnquiryDto(updated[0]);
  }
}

export const enquiryRepository = new EnquiryRepository();
