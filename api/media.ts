import { del, list } from '@vercel/blob';
import { json, requireAdmin } from '../server/adminSession.js';
import { blobMediaItem, MEDIA_PREFIX, mediaPathInfo } from '../src/utils/blobMedia.js';
import type { MediaItem } from '../src/types/media.js';

export default {
  async fetch(request: Request) {
    const denied = requireAdmin(request);
    if (denied) return denied;
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) return json({ error: 'Connect a public Vercel Blob store to enable the Media Library.' }, 503);

    try {
      if (request.method === 'GET') {
        const items: MediaItem[] = [];
        let cursor: string | undefined;
        do {
          const page = await list({ prefix: MEDIA_PREFIX, cursor, token });
          for (const blob of page.blobs) {
            const item = blobMediaItem(blob);
            if (item) items.push(item);
          }
          cursor = page.cursor;
        } while (cursor);
        return json(items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
      }
      if (request.method === 'DELETE') {
        const body = await request.json().catch(() => null);
        if (typeof body?.id !== 'string' || !mediaPathInfo(body.id)) return json({ error: 'Invalid media file.' }, 400);
        await del(body.id, { token });
        return json({ success: true });
      }
      return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, DELETE' });
    } catch (error) {
      console.error('Vercel Blob media request failed', error);
      return json({ error: 'Could not access media storage. Try again.' }, 502);
    }
  },
};
