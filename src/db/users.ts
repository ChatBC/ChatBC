import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { bookmarks, posts, users } from './schema.ts';

export interface ProfilePatch {
  name?: string;
  bio?: string;
  work?: string;
  location?: string;
  mood?: string;
  coverStyle?: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  name?: string,
  avatarUrl?: string | null
) {
  try {
    const cleanName = (name ?? '').trim().slice(0, 60) || email.split('@')[0] || 'ChatBC User';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        name: cleanName,
        avatarUrl: avatarUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateUserProfileByUid(uid: string, patch: ProfilePatch) {
  try {
    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.name !== undefined) updates.name = patch.name.trim().slice(0, 60);
    if (patch.bio !== undefined) updates.bio = patch.bio.trim().slice(0, 240);
    if (patch.work !== undefined) updates.work = patch.work.trim().slice(0, 80);
    if (patch.location !== undefined) updates.location = patch.location.trim().slice(0, 80);
    if (patch.mood !== undefined) updates.mood = patch.mood.trim().slice(0, 80);
    if (patch.coverStyle !== undefined) updates.coverStyle = patch.coverStyle;
    if (patch.avatarUrl !== undefined) updates.avatarUrl = patch.avatarUrl;
    if (patch.coverUrl !== undefined) updates.coverUrl = patch.coverUrl;

    const result = await db
      .update(users)
      .set(updates)
      .where(eq(users.uid, uid))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Database profile update failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listPostsWithAuthors() {
  try {
    return await db
      .select({
        id: posts.id,
        content: posts.content,
        imageUrl: posts.imageUrl,
        createdAt: posts.createdAt,
        authorUid: users.uid,
        authorName: users.name,
        authorAvatar: users.avatarUrl,
      })
      .from(posts)
      .innerJoin(users, eq(posts.userId, users.id))
      .orderBy(desc(posts.createdAt));
  } catch (error) {
    console.error('Database posts fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function toggleUserBookmark(uid: string, postId: number) {
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid));
    const userRow = userRows[0];
    if (!userRow) return null;

    const existing = await db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, userRow.id), eq(bookmarks.postId, postId)));

    if (existing.length > 0) {
      await db.delete(bookmarks).where(eq(bookmarks.id, existing[0].id));
      return { saved: false };
    }

    await db.insert(bookmarks).values({ userId: userRow.id, postId });
    return { saved: true };
  } catch (error) {
    console.error('Database bookmark toggle failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
