import { getDb, schema } from '../db/client';
import { eq, or, sql } from 'drizzle-orm';
import { User, TenantPreferences } from '@/types';
import crypto from 'node:crypto';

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

function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function matchUser(idOrLegacy: string) {
  if (isUuid(idOrLegacy)) {
    return or(eq(schema.users.id, idOrLegacy), eq(schema.users.legacyId, idOrLegacy));
  }
  return eq(schema.users.legacyId, idOrLegacy);
}

export class UserRepository {
  private mapUserDto(row: any, roles: any[] = [], tenantPref?: any): User {
    const role = (roles[0]?.role || 'customer') as User['role'];
    const adminStaffRole = roles[0]?.adminStaffRole || undefined;

    return {
      id: row.legacyId || row.id,
      name: row.name,
      email: row.email || '',
      phone: row.phone,
      role,
      adminTitle: row.adminTitle || undefined,
      adminStaffRole,
      kycStatus: row.kycStatus as User['kycStatus'],
      accountStatus: row.accountStatus as User['accountStatus'],
      phoneVerified: row.phoneVerified,
      identityVerified: row.identityVerified,
      propertyVerified: row.propertyVerified,
      pcVerified: row.pcVerified,
      verifiedLandlord: row.verifiedLandlord,
      isLifetimeFree: row.isLifetimeFree ?? false,
      memberSince: row.memberSince || 'Jan 2026',
      responseTime: row.responseTime || 'Usually replies in 15 mins',
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      tenantPreferences: tenantPref ? {
        preferredLocalities: tenantPref.preferredLocalities || [],
        minBudget: Number(tenantPref.minBudget || 0),
        maxBudget: Number(tenantPref.maxBudget || 1000000),
        propertyTypes: tenantPref.propertyTypes || [],
        bhkOptions: tenantPref.bhkOptions || [],
        moveInDate: tenantPref.moveInDate || '',
        occupantType: (tenantPref.occupantType as any) || 'any',
        familySize: tenantPref.familySize ? Number(tenantPref.familySize) : undefined,
        foodPreference: (tenantPref.foodPreference as any) || 'no_preference',
      } : undefined,
    };
  }

  public async getUsers(): Promise<User[]> {
    const db = await getDb();
    const rows = await db.select().from(schema.users);
    const result: User[] = [];

    for (const row of rows) {
      const roles = await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, row.id));
      const pref = await db.select().from(schema.tenantPreferences).where(eq(schema.tenantPreferences.userId, row.id)).limit(1);
      result.push(this.mapUserDto(row, roles, pref[0]));
    }

    return result;
  }

  public async getUserById(id: string): Promise<User | null> {
    if (!id) return null;
    const db = await getDb();

    // Check by internal UUID or legacyId
    const rows = await db
      .select()
      .from(schema.users)
      .where(matchUser(id))
      .limit(1);

    if (rows.length === 0) return null;

    const row = rows[0];
    const roles = await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, row.id));
    const pref = await db.select().from(schema.tenantPreferences).where(eq(schema.tenantPreferences.userId, row.id)).limit(1);

    return this.mapUserDto(row, roles, pref[0]);
  }

  public async getUserByPhone(phone: string): Promise<User | null> {
    if (!phone) return null;
    const cleanPhone = phone.trim();
    const db = await getDb();

    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.phone, cleanPhone))
      .limit(1);

    if (rows.length === 0) return null;

    const row = rows[0];
    const roles = await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, row.id));
    const pref = await db.select().from(schema.tenantPreferences).where(eq(schema.tenantPreferences.userId, row.id)).limit(1);

    return this.mapUserDto(row, roles, pref[0]);
  }

  public async getUserByEmail(email: string): Promise<User | null> {
    if (!email) return null;
    const cleanEmail = email.toLowerCase().trim();
    const db = await getDb();

    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, cleanEmail))
      .limit(1);

    if (rows.length === 0) return null;

    const row = rows[0];
    const roles = await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, row.id));
    const pref = await db.select().from(schema.tenantPreferences).where(eq(schema.tenantPreferences.userId, row.id)).limit(1);

    return this.mapUserDto(row, roles, pref[0]);
  }

  public async createUser(userData: Partial<User> & { name: string; phone: string; role: User['role'] }): Promise<User> {
    const db = await getDb();
    const legacyId = userData.id || `usr-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const userUuid = deterministicUuid('vassgo:user', legacyId);

    const email = userData.email && userData.email.trim() ? userData.email.trim().toLowerCase() : null;

    await db.transaction(async (tx: any) => {
      await tx.insert(schema.users).values({
        id: userUuid,
        legacyId,
        name: userData.name,
        email,
        phone: userData.phone.trim(),
        accountStatus: userData.accountStatus || 'active',
        kycStatus: userData.kycStatus || 'pending',
        adminTitle: userData.adminTitle || null,
        memberSince: userData.memberSince || 'Jan 2026',
        responseTime: userData.responseTime || 'Usually replies in 15 mins',
        phoneVerified: userData.phoneVerified === true,
        identityVerified: userData.identityVerified === true,
        propertyVerified: userData.propertyVerified === true,
        pcVerified: userData.pcVerified === true,
        verifiedLandlord: userData.verifiedLandlord === true,
      });

      await tx.insert(schema.userRoles).values({
        userId: userUuid,
        role: userData.role,
        adminStaffRole: userData.adminStaffRole || null,
      });

      // P0 Item 14: Log mandatory user consent record upon account creation
      await tx.insert(schema.consentRecords).values({
        userId: userUuid,
        ipAddress: '127.0.0.1',
      });
    });

    return (await this.getUserById(legacyId))!;
  }

  public async updateUser(id: string, updates: Partial<User>): Promise<User | null> {
    const existing = await this.getUserById(id);
    if (!existing) return null;

    const db = await getDb();
    const targetUserId = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(id)).limit(1))[0]?.id;

    if (!targetUserId) return null;

    const patch: any = {
      updatedAt: new Date(),
    };

    if (updates.name !== undefined) patch.name = updates.name;
    if (updates.email !== undefined) patch.email = updates.email ? updates.email.trim().toLowerCase() : null;
    if (updates.phone !== undefined) patch.phone = updates.phone.trim();
    if (updates.accountStatus !== undefined) patch.accountStatus = updates.accountStatus;
    if (updates.kycStatus !== undefined) patch.kycStatus = updates.kycStatus;
    if (updates.adminTitle !== undefined) patch.adminTitle = updates.adminTitle;
    if (updates.phoneVerified !== undefined) patch.phoneVerified = updates.phoneVerified;
    if (updates.identityVerified !== undefined) patch.identityVerified = updates.identityVerified;
    if (updates.propertyVerified !== undefined) patch.propertyVerified = updates.propertyVerified;
    if (updates.pcVerified !== undefined) patch.pcVerified = updates.pcVerified;
    if (updates.verifiedLandlord !== undefined) patch.verifiedLandlord = updates.verifiedLandlord;
    if (updates.isLifetimeFree !== undefined) patch.isLifetimeFree = updates.isLifetimeFree;

    await db.update(schema.users).set(patch).where(eq(schema.users.id, targetUserId));

    if (updates.role !== undefined || updates.adminStaffRole !== undefined) {
      await db.update(schema.userRoles).set({
        role: updates.role || existing.role,
        adminStaffRole: updates.adminStaffRole !== undefined ? updates.adminStaffRole : (existing.adminStaffRole || null),
      }).where(eq(schema.userRoles.userId, targetUserId));
    }

    return (await this.getUserById(targetUserId)) || null;
  }

  public async deleteUser(id: string): Promise<boolean> {
    const db = await getDb();
    const deleted = await db.delete(schema.users).where(matchUser(id)).returning({ id: schema.users.id });
    return deleted.length > 0;
  }

  public async updateTenantPreferences(userId: string, preferences: TenantPreferences): Promise<User | null> {
    const user = await this.getUserById(userId);
    if (!user) return null;

    const db = await getDb();
    const targetUserId = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0]?.id;
    if (!targetUserId) return null;

    await db.insert(schema.tenantPreferences).values({
      userId: targetUserId,
      preferredLocalities: preferences.preferredLocalities || [],
      minBudget: String(preferences.minBudget || 0),
      maxBudget: String(preferences.maxBudget || 1000000),
      propertyTypes: preferences.propertyTypes || [],
      bhkOptions: preferences.bhkOptions || [],
      moveInDate: preferences.moveInDate ? preferences.moveInDate.substring(0, 10) : null,
      occupantType: preferences.occupantType || 'any',
      familySize: preferences.familySize || null,
      foodPreference: preferences.foodPreference || 'no_preference',
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: schema.tenantPreferences.userId,
      set: {
        preferredLocalities: preferences.preferredLocalities || [],
        minBudget: String(preferences.minBudget || 0),
        maxBudget: String(preferences.maxBudget || 1000000),
        propertyTypes: preferences.propertyTypes || [],
        bhkOptions: preferences.bhkOptions || [],
        moveInDate: preferences.moveInDate ? preferences.moveInDate.substring(0, 10) : null,
        occupantType: preferences.occupantType || 'any',
        familySize: preferences.familySize || null,
        foodPreference: preferences.foodPreference || 'no_preference',
        updatedAt: new Date(),
      },
    });

    return (await this.getUserById(targetUserId)) || null;
  }

  public async getApprovedLandlordsCount(): Promise<number> {
    const db = await getDb();
    const rows = await db
      .select({ count: sql<number>`count(distinct ${schema.properties.landlordId})` })
      .from(schema.properties)
      .where(eq(schema.properties.status, 'approved'));
    return Number(rows[0]?.count || 0);
  }
}

export const userRepository = new UserRepository();
