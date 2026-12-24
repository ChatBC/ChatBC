import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  listPostsWithAuthors,
  toggleUserBookmark,
  updateUserProfileByUid,
} from './src/db/users.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isSafeImageValue = (val: unknown): val is string | null => {
  if (val === null) return true;
  if (typeof val !== 'string') return false;
  if (!val) return false;
  return (
    val.startsWith('https://') ||
    val.startsWith('data:image/jpeg;base64,') ||
    val.startsWith('data:image/png;base64,') ||
    val.startsWith('data:image/webp;base64,')
  );
};

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT'] || 3000);

  app.use(express.json({ limit: '6mb' }));

  // Protected API routes backed by Cloud SQL (PostgreSQL) & verified by Firebase Auth
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const picture = typeof req.user!.picture === 'string' ? req.user!.picture : null;
      const user = await getOrCreateUser(uid, email, name, picture);
      res.json({
        user: {
          uid: user.uid,
          name: user.name,
          bio: user.bio,
          work: user.work,
          location: user.location,
          mood: user.mood,
          avatarUrl: user.avatarUrl,
          coverUrl: user.coverUrl,
          coverStyle: user.coverStyle,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Failed to sync user:', error);
      res.status(500).json({ error: 'Unable to load account right now.' });
    }
  });

  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);

      const body = req.body as Record<string, unknown>;
      const patch: Record<string, unknown> = {};

      if (typeof body.name === 'string') {
        const cleanName = body.name.trim();
        if (cleanName.length < 2) {
          res.status(400).json({ error: 'Name must be at least 2 characters.' });
          return;
        }
        patch.name = cleanName.slice(0, 60);
      }
      if (typeof body.bio === 'string') patch.bio = body.bio.slice(0, 240);
      if (typeof body.work === 'string') patch.work = body.work.slice(0, 80);
      if (typeof body.location === 'string') patch.location = body.location.slice(0, 80);
      if (typeof body.mood === 'string') patch.mood = body.mood.slice(0, 80);
      if (
        typeof body.coverStyle === 'string' &&
        ['royal', 'sunset', 'emerald', 'ocean', 'plum', 'midnight'].includes(body.coverStyle)
      ) {
        patch.coverStyle = body.coverStyle;
      }
      if (body.avatarUrl !== undefined && isSafeImageValue(body.avatarUrl)) {
        patch.avatarUrl = body.avatarUrl;
      }
      if (body.coverUrl !== undefined && isSafeImageValue(body.coverUrl)) {
        patch.coverUrl = body.coverUrl;
      }

      const updated = await updateUserProfileByUid(uid, patch);
      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      res.json({
        user: {
          uid: updated.uid,
          name: updated.name,
          bio: updated.bio,
          work: updated.work,
          location: updated.location,
          mood: updated.mood,
          avatarUrl: updated.avatarUrl,
          coverUrl: updated.coverUrl,
          coverStyle: updated.coverStyle,
          createdAt: updated.createdAt,
        },
      });
    } catch (error) {
      console.error('Failed to update profile:', error);
      res.status(500).json({ error: 'Unable to update profile right now.' });
    }
  });

  app.get('/api/posts', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const rows = await listPostsWithAuthors();
      res.json({ posts: rows });
    } catch (error) {
      console.error('Failed to list posts:', error);
      res.status(500).json({ error: 'Unable to load posts right now.' });
    }
  });

  app.post('/api/bookmarks/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const postId = Number((req.body as { postId?: unknown }).postId);
      if (!Number.isInteger(postId) || postId <= 0) {
        res.status(400).json({ error: 'Invalid post id.' });
        return;
      }
      const result = await toggleUserBookmark(req.user!.uid, postId);
      if (!result) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to toggle bookmark:', error);
      res.status(500).json({ error: 'Unable to update bookmark right now.' });
    }
  });

  app.get('/api/admin/overview', requireAuth, async (req: AuthRequest, res) => {
    const allowedAdminEmail = (process.env['ADMIN_EMAIL'] ?? '').trim().toLowerCase();
    const userEmail = (req.user?.email ?? '').trim().toLowerCase();
    if (!allowedAdminEmail || userEmail !== allowedAdminEmail) {
      res.status(403).json({ error: 'Forbidden: Admin permission required.' });
      return;
    }
    try {
      const rows = await listPostsWithAuthors();
      res.json({ totalPosts: rows.length });
    } catch (error) {
      console.error('Failed to load admin overview:', error);
      res.status(500).json({ error: 'Unable to load overview right now.' });
    }
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ChatBC server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
