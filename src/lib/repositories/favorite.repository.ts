import { getDb, schema } from '../db/client';
import { eq, and } from 'drizzle-orm';
import { matchProperty, matchUser } from './utils';

export class FavoriteRepository {
  public async getFavorites(userId: string): Promise<string[]> {
    if (!userId) return [];
    const db = await getDb();

    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return [];

    const rows = await db
      .select({
        listingCode: schema.properties.listingCode,
        propertyId: schema.properties.id,
      })
      .from(schema.favorites)
      .innerJoin(schema.properties, eq(schema.properties.id, schema.favorites.propertyId))
      .where(eq(schema.favorites.userId, u.id));

    return rows.map((r: any) => r.listingCode || r.propertyId);
  }

  public async toggleFavorite(userId: string, propertyId: string): Promise<{ success: boolean; isFavorite: boolean; favorites: string[] }> {
    const db = await getDb();

    // Resolve user UUID
    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return { success: false, isFavorite: false, favorites: [] };

    // Resolve property UUID
    const p = (await db.select({ id: schema.properties.id }).from(schema.properties).where(matchProperty(propertyId)).limit(1))[0];
    if (!p) return { success: false, isFavorite: false, favorites: await this.getFavorites(userId) };

    const existing = await db
      .select()
      .from(schema.favorites)
      .where(and(eq(schema.favorites.userId, u.id), eq(schema.favorites.propertyId, p.id)))
      .limit(1);

    let isFav = false;
    if (existing.length > 0) {
      // Remove
      await db.delete(schema.favorites).where(and(eq(schema.favorites.userId, u.id), eq(schema.favorites.propertyId, p.id)));
      isFav = false;
    } else {
      // Add
      await db.insert(schema.favorites).values({
        userId: u.id,
        propertyId: p.id,
      }).onConflictDoNothing();
      isFav = true;
    }

    const currentList = await this.getFavorites(userId);
    return { success: true, isFavorite: isFav, favorites: currentList };
  }
}

export const favoriteRepository = new FavoriteRepository();
