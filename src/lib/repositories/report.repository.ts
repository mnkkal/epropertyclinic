import { getDb, schema } from '../db/client';
import { eq, desc } from 'drizzle-orm';
import { PropertyReport } from '@/types';
import { matchProperty, matchUser, deterministicUuid } from './utils';

export class ReportRepository {
  private async mapReportDto(row: any): Promise<PropertyReport> {
    const db = await getDb();
    const prop = (await db.select({ listingCode: schema.properties.listingCode, title: schema.properties.title }).from(schema.properties).where(eq(schema.properties.id, row.propertyId)).limit(1))[0];
    const landlord = (await db.select({ legacyId: schema.users.legacyId, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, row.landlordId)).limit(1))[0];

    return {
      id: row.id,
      propertyId: prop?.listingCode || row.propertyId,
      propertyTitle: prop?.title || 'Rental Property',
      propertyCity: 'Jaipur',
      landlordId: landlord?.legacyId || row.landlordId,
      landlordName: landlord?.name || 'Jaipur Landlord',
      reporterName: row.reporterName,
      reporterPhone: row.reporterPhone,
      reporterEmail: row.reporterEmail || undefined,
      reasonCategory: row.reasonCategory,
      details: row.details,
      status: row.status as PropertyReport['status'],
      adminNotes: row.adminNotes || undefined,
      actionTaken: row.actionTaken as any,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      resolvedAt: row.resolvedAt ? new Date(row.resolvedAt).toISOString() : undefined,
    };
  }

  public async createReport(report: Omit<PropertyReport, 'id' | 'createdAt' | 'status'>): Promise<PropertyReport> {
    const db = await getDb();

    // Resolve property and landlord
    const p = (await db.select({ id: schema.properties.id, landlordId: schema.properties.landlordId }).from(schema.properties).where(matchProperty(report.propertyId)).limit(1))[0];
    const propId = p?.id || report.propertyId;
    const landlordId = p?.landlordId || report.landlordId;

    const repId = `rep-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const repUuid = deterministicUuid('vassgo:report', repId);

    const inserted = await db.insert(schema.propertyReports).values({
      id: repUuid,
      propertyId: propId,
      landlordId,
      reporterName: report.reporterName,
      reporterPhone: report.reporterPhone,
      reporterEmail: report.reporterEmail || null,
      reasonCategory: report.reasonCategory,
      details: report.details,
      status: 'pending',
    }).returning();

    return await this.mapReportDto(inserted[0]);
  }

  public async getReports(): Promise<PropertyReport[]> {
    const db = await getDb();
    const rows = await db.select().from(schema.propertyReports).orderBy(desc(schema.propertyReports.createdAt));
    const results: PropertyReport[] = [];
    for (const r of rows) {
      results.push(await this.mapReportDto(r));
    }
    return results;
  }

  public async updateReport(id: string, updates: Partial<PropertyReport>): Promise<PropertyReport | null> {
    const db = await getDb();
    const patch: any = {};
    if (updates.status !== undefined) patch.status = updates.status;
    if (updates.adminNotes !== undefined) patch.adminNotes = updates.adminNotes;
    if (updates.actionTaken !== undefined) patch.actionTaken = updates.actionTaken;
    if (updates.status === 'resolved' || updates.status === 'dismissed') {
      patch.resolvedAt = new Date();
    }

    const updated = await db
      .update(schema.propertyReports)
      .set(patch)
      .where(eq(schema.propertyReports.id, id))
      .returning();

    if (updated.length === 0) return null;
    return await this.mapReportDto(updated[0]);
  }

  public async updateReportStatus(
    id: string,
    status: PropertyReport['status'],
    actionTaken?: PropertyReport['actionTaken'],
    adminNotes?: string
  ): Promise<PropertyReport | null> {
    return this.updateReport(id, { status, actionTaken, adminNotes });
  }
}

export const reportRepository = new ReportRepository();
