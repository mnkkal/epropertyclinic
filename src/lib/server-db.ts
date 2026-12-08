import crypto from 'crypto';
import {
  SessionSigningUnavailableError,
  adminAuthAvailable,
  bootstrapEmailsAllowed,
  configuredAdminPassword,
  configuredAdminPin,
  configuredAdminSigningSecret,
} from '@/lib/admin-identity';

export { SessionSigningUnavailableError } from '@/lib/admin-identity';

import {
  Property,
  User,
  Enquiry,
  PropertyReport,
  AdminStats,
  SearchFilters,
  ViewingRequest,
  AppNotification,
  TenantPreferences,
  DeletedListingRecord,
  DocumentAccessLog,
  AdminStaffRole,
  CallbackRequest,
  CallbackCallTime,
  CallbackStatus,
  CallbackNotes,
  ListingStatus,
} from '@/types';

import {
  type ModerationAction,
  type DuplicateMatch,
  effectiveListingStatus,
} from '@/lib/listing-moderation';

import { propertyRepository, type ModerationOutcome } from './repositories/property.repository';
export type { ModerationOutcome };
import { userRepository } from './repositories/user.repository';
import { enquiryRepository } from './repositories/enquiry.repository';
import { viewingRepository } from './repositories/viewing.repository';
import { callbackRepository } from './repositories/callback.repository';
import { draftRepository } from './repositories/draft.repository';
import { notificationRepository } from './repositories/notification.repository';
import { reportRepository } from './repositories/report.repository';
import { favoriteRepository } from './repositories/favorite.repository';
import { verificationRepository } from './repositories/verification.repository';
import { getDb, schema } from './db/client';
import { and, desc, eq, isNull } from 'drizzle-orm';

/**
 * Plan 2 Relational Thin Facade:
 * Replaces the monolithic JSON document store with relational PostgreSQL repositories.
 * Preserves the exact public interface expected by all existing route handlers.
 */
class AppDatabase {
  constructor() {}

  public async ensureLoaded(_force: boolean = false): Promise<void> {
    // Probes database connection
    await getDb();
  }

  public async saveToDisk(): Promise<void> {
    // No-op in Plan 2 relational architecture. Data is persisted directly to PostgreSQL.
  }

  public async resetToSeed(): Promise<void> {
    // No-op
  }

  private getSigningSecret(): string {
    return configuredAdminSigningSecret() || process.env.ADMIN_SECRET?.trim() || '';
  }

  // --- Admin Authentication & Session Management ---
  public async authenticateAdmin(
    email: string,
    password?: string,
    pin?: string
  ): Promise<{ success: boolean; token?: string; error?: string; adminUser?: any }> {
    if (!adminAuthAvailable()) {
      return { success: false, error: 'Admin account not found.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    const admin = await userRepository.getUserByEmail(cleanEmail);

    const masterPass = configuredAdminPassword();
    const masterPin = configuredAdminPin();

    if (!admin && !bootstrapEmailsAllowed().includes(cleanEmail)) {
      return { success: false, error: 'Admin account not found.' };
    }

    if (admin && admin.role !== 'admin') {
      return { success: false, error: 'Access denied: not an admin.' };
    }

    let authPassed = false;
    if (admin) {
      if (password && masterPass && password === masterPass) authPassed = true;
    }

    if (!authPassed && bootstrapEmailsAllowed().includes(cleanEmail)) {
      if (password && masterPass && password === masterPass) authPassed = true;
    }

    if (!authPassed) {
      return { success: false, error: 'Invalid admin email or password.' };
    }

    const signingSecret = this.getSigningSecret();
    if (!signingSecret) {
      throw new SessionSigningUnavailableError();
    }

    const payloadObj = {
      sub: admin?.id || 'usr-adm-001',
      email: cleanEmail,
      role: 'admin',
      adminStaffRole: admin?.adminStaffRole || 'super_admin',
      name: admin?.name || 'Property Clinic Administrator',
      iat: Date.now(),
      exp: Date.now() + 8 * 60 * 60 * 1000, // 8 hours
    };

    const payloadStr = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const signature = crypto.createHmac('sha256', signingSecret).update(payloadStr).digest('base64url');
    const token = `pc_adm.${payloadStr}.${signature}`;

    return {
      success: true,
      token,
      adminUser: {
        id: admin?.id || 'usr-adm-001',
        name: admin?.name || 'Property Clinic Administrator',
        email: cleanEmail,
        role: 'admin',
        adminTitle: admin?.adminTitle || 'Super Admin',
        adminStaffRole: admin?.adminStaffRole || 'super_admin',
      },
    };
  }

  public verifyAdminToken(token?: string | null): boolean {
    if (!token) return false;
    const signingSecret = this.getSigningSecret();
    if (!signingSecret) return false;

    if (token.startsWith('pc_adm.')) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const [, payloadStr, sig] = parts;
        try {
          const expectedSig = crypto.createHmac('sha256', signingSecret).update(payloadStr).digest('base64url');
          if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
            const payload = JSON.parse(Buffer.from(payloadStr, 'base64url').toString('utf-8'));
            if (payload && payload.role === 'admin' && payload.exp > Date.now()) {
              return true;
            }
          }
        } catch {
          return false;
        }
      }
    }
    return false;
  }

  public getAdminIdentity(token?: string | null): {
    id: string;
    email: string;
    name: string;
    role: string;
    adminStaffRole: AdminStaffRole;
  } | null {
    if (!token) return null;
    const signingSecret = this.getSigningSecret();
    if (!signingSecret) return null;

    if (token.startsWith('pc_adm.')) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const [, payloadStr, sig] = parts;
        try {
          const expectedSig = crypto.createHmac('sha256', signingSecret).update(payloadStr).digest('base64url');
          if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
            const payload = JSON.parse(Buffer.from(payloadStr, 'base64url').toString('utf-8'));
            if (payload && payload.role === 'admin' && payload.exp > Date.now()) {
              return {
                id: payload.sub,
                email: payload.email,
                name: payload.name,
                role: payload.role,
                adminStaffRole: payload.adminStaffRole as AdminStaffRole,
              };
            }
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  public revokeAdminToken(_token: string): void {
    // Stateless token expired on client or key rotation
  }

  // --- User Authentication & Session Management ---
  private hashOtp(cleanPhone: string, otp: string): string {
    const salt = this.getSigningSecret() || 'pc-otp-salt-2026';
    return crypto.createHash('sha256').update(`${cleanPhone}:${otp}:${salt}`).digest('hex');
  }

  public async sendUserOtp(phone: string): Promise<{ success: boolean; simulatedOtp?: string; error?: string }> {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const db = await getDb();
    const now = new Date();

    // Respect existing brute-force lockout if active
    const existing = await db
      .select()
      .from(schema.otpChallenges)
      .where(and(eq(schema.otpChallenges.phone, cleanPhone), isNull(schema.otpChallenges.consumedAt)))
      .orderBy(desc(schema.otpChallenges.createdAt))
      .limit(1);

    const latest = existing[0];
    if (latest?.lockedUntil && now < new Date(latest.lockedUntil)) {
      return {
        success: false,
        error: 'Too many incorrect attempts. Please wait 15 minutes before trying again.',
      };
    }

    // Invalidate any prior unconsumed challenges for this phone
    if (latest) {
      await db
        .update(schema.otpChallenges)
        .set({ consumedAt: now })
        .where(and(eq(schema.otpChallenges.phone, cleanPhone), isNull(schema.otpChallenges.consumedAt)));
    }

    const simulatedOtp = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    const verifierHash = this.hashOtp(cleanPhone, simulatedOtp);

    await db.insert(schema.otpChallenges).values({
      phone: cleanPhone,
      verifierHash,
      attemptsCount: 0,
      expiresAt,
    });

    return { success: true, simulatedOtp };
  }

  public async verifyUserOtp(phone: string, inputOtp: string): Promise<{ success: boolean; error?: string; lockedUntil?: number }> {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const trimmedOtp = inputOtp.trim();
    const db = await getDb();
    const now = new Date();

    // P0 Item 3: Dev bypass strictly guarded by explicit developer switch ALLOW_DEV_OTP=true, NEVER in production
    const isProduction =
      process.env.NODE_ENV === "production" ||
      process.env.VERCEL === "1" ||
      process.env.PC_ENV === "production";
    const allowDevOtp = !isProduction && process.env.ALLOW_DEV_OTP === "true";
    if (allowDevOtp && trimmedOtp === "123456") {
      await db
        .update(schema.otpChallenges)
        .set({ consumedAt: now })
        .where(and(eq(schema.otpChallenges.phone, cleanPhone), isNull(schema.otpChallenges.consumedAt)))
        .catch(() => {});
      return { success: true };
    }

    const rows = await db
      .select()
      .from(schema.otpChallenges)
      .where(and(eq(schema.otpChallenges.phone, cleanPhone), isNull(schema.otpChallenges.consumedAt)))
      .orderBy(desc(schema.otpChallenges.createdAt))
      .limit(1);

    const challenge = rows[0];

    if (!challenge) {
      return { success: false, error: "OTP request expired or not found. Please request a new OTP." };
    }

    if (challenge.lockedUntil && now < new Date(challenge.lockedUntil)) {
      return {
        success: false,
        error: 'Too many incorrect attempts. Please wait before trying again.',
        lockedUntil: new Date(challenge.lockedUntil).getTime(),
      };
    }

    if (now > new Date(challenge.expiresAt)) {
      await db
        .update(schema.otpChallenges)
        .set({ consumedAt: now })
        .where(eq(schema.otpChallenges.id, challenge.id));
      return { success: false, error: 'OTP has expired. Please request a new OTP.' };
    }

    const expectedHash = this.hashOtp(cleanPhone, trimmedOtp);
    const match =
      challenge.verifierHash.length === expectedHash.length &&
      crypto.timingSafeEqual(Buffer.from(challenge.verifierHash), Buffer.from(expectedHash));

    if (!match) {
      const nextAttempts = challenge.attemptsCount + 1;
      if (nextAttempts >= 5) {
        const lockedUntilDate = new Date(Date.now() + 15 * 60 * 1000);
        await db
          .update(schema.otpChallenges)
          .set({ attemptsCount: nextAttempts, lockedUntil: lockedUntilDate })
          .where(eq(schema.otpChallenges.id, challenge.id));
        return {
          success: false,
          error: 'Too many incorrect attempts. Account locked for 15 minutes.',
          lockedUntil: lockedUntilDate.getTime(),
        };
      }
      await db
        .update(schema.otpChallenges)
        .set({ attemptsCount: nextAttempts })
        .where(eq(schema.otpChallenges.id, challenge.id));
      return { success: false, error: `Invalid OTP. ${5 - nextAttempts} attempts remaining.` };
    }

    await db
      .update(schema.otpChallenges)
      .set({ consumedAt: now })
      .where(eq(schema.otpChallenges.id, challenge.id));
    return { success: true };
  }

  public createUserSession(userOrId: User | string): { token: string; user?: User } {
    const signingSecret = this.getSigningSecret();
    if (!signingSecret) throw new SessionSigningUnavailableError();

    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const expiresAt = Date.now() + 90 * 24 * 60 * 60 * 1000; // 90 days session TTL

    const payloadObj = {
      sub: userId,
      iat: Date.now(),
      exp: expiresAt,
    };

    const payloadStr = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const signature = crypto.createHmac('sha256', signingSecret).update(payloadStr).digest('base64url');
    const token = `pc_usr.${payloadStr}.${signature}`;

    return {
      token,
      user: typeof userOrId !== 'string' ? userOrId : undefined,
    };
  }

  public verifyUserSession(token?: string | null): string | null {
    if (!token) return null;
    const signingSecret = this.getSigningSecret();
    if (!signingSecret) return null;

    if (token.startsWith('pc_usr.')) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const [, payloadStr, sig] = parts;
        try {
          const expectedSig = crypto.createHmac('sha256', signingSecret).update(payloadStr).digest('base64url');
          if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
            const payload = JSON.parse(Buffer.from(payloadStr, 'base64url').toString('utf-8'));
            if (payload && payload.sub && payload.exp > Date.now()) {
              return payload.sub;
            }
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  public revokeUserSession(_token: string): void {
    // Stateless token expired on client
  }

  // --- Properties Delegations ---
  public async getProperties(filters?: SearchFilters, allowAllStatuses: boolean = false): Promise<Property[]> {
    return propertyRepository.getProperties(filters, allowAllStatuses);
  }

  public async getPropertyById(id: string): Promise<Property | null> {
    return propertyRepository.getPropertyById(id);
  }

  public async getPropertiesByLandlord(landlordId: string): Promise<Property[]> {
    return propertyRepository.getPropertiesByLandlord(landlordId);
  }

  public async getPropertyBySubmissionKey(submissionKey: string, landlordId: string): Promise<Property | undefined> {
    return propertyRepository.getPropertyBySubmissionKey(submissionKey, landlordId);
  }

  public async createProperty(
    property: Omit<Property, 'id' | 'createdAt' | 'updatedAt' | 'views' | 'enquiriesCount' | 'rating' | 'reviewsCount'>
  ): Promise<Property> {
    return propertyRepository.createProperty(property);
  }

  public async updateProperty(id: string, updates: Partial<Property>): Promise<Property | null> {
    return propertyRepository.updateProperty(id, updates);
  }

  public async moderateProperty(params: {
    id: string;
    action: ModerationAction;
    actor: string;
    payload?: Record<string, unknown>;
  }): Promise<ModerationOutcome> {
    return propertyRepository.moderateProperty(params);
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
    return propertyRepository.permanentlyDeleteProperty(params);
  }

  public async findPropertyDuplicates(id: string): Promise<DuplicateMatch[] | null> {
    return propertyRepository.findPropertyDuplicates(id);
  }

  public async confirmPropertyAvailability(id: string, isAvailable: boolean = true): Promise<Property | null> {
    return propertyRepository.confirmPropertyAvailability(id, isAvailable);
  }

  public async incrementViews(id: string): Promise<void> {
    return propertyRepository.incrementViews(id);
  }

  public async deleteProperty(id: string): Promise<boolean> {
    return propertyRepository.deleteProperty(id);
  }

  // --- Viewings Delegations ---
  public async createViewing(viewingData: Omit<ViewingRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>): Promise<ViewingRequest> {
    return viewingRepository.createViewing(viewingData);
  }

  public async getViewings(filters?: { landlordId?: string; tenantId?: string; propertyId?: string }): Promise<ViewingRequest[]> {
    return viewingRepository.getViewings(filters);
  }

  public async updateViewingStatus(
    id: string,
    status: ViewingRequest['status'],
    landlordNotes?: string
  ): Promise<ViewingRequest | null> {
    return viewingRepository.updateViewingStatus(id, status, landlordNotes);
  }

  // --- Notifications Delegations ---
  public async createNotification(
    userId: string,
    title: string,
    message: string,
    type: AppNotification['type'] = 'system',
    linkUrl?: string
  ): Promise<AppNotification> {
    return notificationRepository.createNotification(userId, title, message, type, linkUrl);
  }

  public async getUserNotifications(userId: string): Promise<AppNotification[]> {
    return notificationRepository.getUserNotifications(userId);
  }

  public async markNotificationRead(id: string, userId: string): Promise<boolean> {
    return notificationRepository.markNotificationRead(id, userId);
  }

  public async markAllNotificationsRead(userId: string): Promise<void> {
    return notificationRepository.markAllNotificationsRead(userId);
  }

  // --- Users Delegations ---
  public async getUsers(): Promise<User[]> {
    return userRepository.getUsers();
  }

  public async getUserById(id: string): Promise<User | null> {
    return userRepository.getUserById(id);
  }

  public async getUserByPhone(phone: string): Promise<User | null> {
    return userRepository.getUserByPhone(phone);
  }

  public async getUserByEmail(email: string): Promise<User | null> {
    return userRepository.getUserByEmail(email);
  }

  public async createUser(user: Partial<User> & { name: string; phone: string; role: User['role'] }): Promise<User> {
    return userRepository.createUser(user);
  }

  public async updateUser(id: string, updates: Partial<User>): Promise<User | null> {
    return userRepository.updateUser(id, updates);
  }

  public async deleteUser(id: string): Promise<boolean> {
    return userRepository.deleteUser(id);
  }

  public async updateTenantPreferences(userId: string, preferences: TenantPreferences): Promise<User | null> {
    return userRepository.updateTenantPreferences(userId, preferences);
  }

  public async getLandlordProfileStats(landlordId: string) {
    const landlord = await userRepository.getUserById(landlordId);
    const properties = await propertyRepository.getPropertiesByLandlord(landlordId);
    const activeProperties = properties.filter((p) => p.status === 'approved');

    return {
      name: landlord?.name || 'Jaipur Landlord',
      phone: landlord?.phone || '',
      email: landlord?.email || '',
      memberSince: landlord?.memberSince || 'Jan 2026',
      responseTime: landlord?.responseTime || 'Usually replies in 20 mins',
      phoneVerified: landlord?.phoneVerified ?? true,
      identityVerified: landlord?.identityVerified ?? false,
      pcVerified: landlord?.pcVerified ?? false,
      activeListingsCount: activeProperties.length,
      totalListingsCount: properties.length,
    };
  }

  public async getApprovedLandlordsCount(): Promise<number> {
    return userRepository.getApprovedLandlordsCount();
  }

  // --- Enquiries Delegations ---
  public async createEnquiry(enquiry: Omit<Enquiry, 'id' | 'createdAt' | 'status'>): Promise<Enquiry> {
    return enquiryRepository.createEnquiry(enquiry);
  }

  public async getEnquiries(landlordId?: string, senderId?: string): Promise<Enquiry[]> {
    return enquiryRepository.getEnquiries(landlordId, senderId);
  }

  public async getEnquiriesBySender(senderId: string): Promise<Enquiry[]> {
    return enquiryRepository.getEnquiriesBySender(senderId);
  }

  public async updateEnquiryStatus(id: string, status: Enquiry['status']): Promise<Enquiry | null> {
    return enquiryRepository.updateEnquiryStatus(id, status);
  }

  // --- Reports Delegations ---
  public async createReport(report: Omit<PropertyReport, 'id' | 'createdAt' | 'status'>): Promise<PropertyReport> {
    return reportRepository.createReport(report);
  }

  public async getReports(): Promise<PropertyReport[]> {
    return reportRepository.getReports();
  }

  public async updateReport(id: string, updates: Partial<PropertyReport>): Promise<PropertyReport | null> {
    return reportRepository.updateReport(id, updates);
  }

  public async updateReportStatus(
    id: string,
    status: PropertyReport['status'],
    actionTaken?: PropertyReport['actionTaken'],
    adminNotes?: string
  ): Promise<PropertyReport | null> {
    return reportRepository.updateReportStatus(id, status, actionTaken, adminNotes);
  }

  // --- Favorites Delegations ---
  public async getFavorites(userId: string): Promise<string[]> {
    return favoriteRepository.getFavorites(userId);
  }

  public async toggleFavorite(userId: string, propertyId: string): Promise<{ success: boolean; isFavorite: boolean; favorites: string[] }> {
    return favoriteRepository.toggleFavorite(userId, propertyId);
  }

  // --- Admin Stats ---
  public async getAdminStats(): Promise<AdminStats> {
    const properties = await propertyRepository.getProperties(undefined, true);
    const users = await userRepository.getUsers();
    const enquiries = await enquiryRepository.getEnquiries();
    const viewings = await viewingRepository.getViewings();
    const reports = await reportRepository.getReports();

    const countByStatus = (status: ListingStatus) =>
      properties.filter((p) => effectiveListingStatus(p) === status).length;

    const totalProperties = properties.length;
    const activeProperties = countByStatus('approved');
    const pendingProperties = countByStatus('pending');
    const rejectedProperties = countByStatus('rejected');
    const suspendedProperties = countByStatus('suspended');
    const rentedProperties = countByStatus('rented');
    const featuredProperties = properties.filter((p) => p.featured).length;

    const totalUsers = users.length;
    const totalLandlords = users.filter((u) => u.role === 'landlord').length;
    const totalCustomers = users.filter((u) => u.role === 'customer').length;
    const verifiedLandlords = users.filter((u) => u.verifiedLandlord || u.kycStatus === 'verified').length;
    const suspendedUsers = users.filter((u) => u.accountStatus === 'suspended').length;

    const totalEnquiries = enquiries.length;
    const totalViewings = viewings.length;
    const totalReports = reports.length;
    const pendingReports = reports.filter((r) => r.status === 'pending').length;

    return {
      totalProperties,
      activeProperties,
      pendingProperties,
      rejectedProperties,
      suspendedProperties,
      rentedProperties,
      featuredProperties,
      totalUsers,
      totalLandlords,
      totalCustomers,
      verifiedLandlords,
      suspendedUsers,
      totalEnquiries,
      totalViewings,
      totalReports,
      pendingReports,
      citiesCount: { Jaipur: totalProperties },
    };
  }

  // --- Verification Logs Delegations ---
  public async logDocumentAccess(entry: Omit<DocumentAccessLog, 'id' | 'accessedAt'>): Promise<DocumentAccessLog> {
    return verificationRepository.logDocumentAccess(entry);
  }

  public async getDocumentAccessLogs(limit: number = 100): Promise<DocumentAccessLog[]> {
    return verificationRepository.getDocumentAccessLogs(limit);
  }

  // --- Callbacks Delegations ---
  public async getCallbackCountToday(mobile: string): Promise<number> {
    return callbackRepository.getCallbackCountToday(mobile);
  }

  public async getOpenCallbackForClient(params: { id?: string | null; mobile?: string | null }): Promise<CallbackRequest | null> {
    return callbackRepository.getOpenCallbackForClient(params);
  }

  public async createCallbackRequest(input: {
    userId?: string;
    customerName?: string;
    loggedIn: boolean;
    userRoleLabel?: string;
    mobile: string;
    email?: string;
    askedFrom: string;
    draftListingSummary?: string;
    callTime: CallbackCallTime;
    description?: string;
  }): Promise<{ ok: boolean; success: boolean; status: number; error?: string; limitReached?: boolean; request?: CallbackRequest }> {
    return callbackRepository.createCallbackRequest(input);
  }

  public async cancelCallbackByCustomer(id: string, mobile: string): Promise<{ ok: boolean; success: boolean; status: number; error?: string; request?: CallbackRequest }> {
    return callbackRepository.cancelCallbackByCustomer(id, mobile);
  }

  public async getAllCallbackRequests(): Promise<{ requests: CallbackRequest[]; total: number }> {
    return callbackRepository.getAllCallbackRequests();
  }

  public async takeCallbackRequest(id: string, staffName: string): Promise<CallbackRequest | null> {
    return callbackRepository.takeCallbackRequest(id, staffName);
  }

  public async updateCallbackByAdmin(
    id: string,
    staffName: string,
    updates: {
      status?: CallbackStatus;
      notes?: Partial<CallbackNotes>;
    }
  ): Promise<CallbackRequest | null> {
    return callbackRepository.updateCallbackByAdmin(id, staffName, updates);
  }

  // --- Listing Drafts Delegations ---
  public async getListingDraft(userId: string): Promise<{ data: Record<string, unknown>; updatedAt: string } | null> {
    return draftRepository.getListingDraft(userId);
  }

  public async saveListingDraft(userId: string, data: Record<string, unknown>): Promise<string> {
    return draftRepository.saveListingDraft(userId, data);
  }

  public async clearListingDraft(userId: string): Promise<void> {
    return draftRepository.clearListingDraft(userId);
  }
}

export const db = new AppDatabase();
