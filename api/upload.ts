import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { json, requireAdmin } from '../server/adminSession.js';
import { MAX_BLOB_UPLOAD_BYTES, mediaPathInfo } from '../src/utils/blobMedia.js';

export default {
  async fetch(request: Request) {
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    const denied = requireAdmin(request);
    if (denied) return denied;
    if (!process.env.BLOB_READ_WRITE_TOKEN) return json({ error: 'Connect a public Vercel Blob store to enable uploads.' }, 503);

    const body: HandleUploadBody | null = await request.json().catch(() => null);
    if (body?.type !== 'blob.generate-client-token' || typeof body.payload?.pathname !== 'string') {
      return json({ error: 'Invalid upload request.' }, 400);
    }
    const media = mediaPathInfo(body.payload.pathname);
    if (!media) return json({ error: 'Unsupported media format.' }, 400);
    try {
      const result = await handleUpload({
        body,
        request,
        token: process.env.BLOB_READ_WRITE_TOKEN,
        onBeforeGenerateToken: async () => ({
          allowedContentTypes: [media.mimeType],
          maximumSizeInBytes: MAX_BLOB_UPLOAD_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil: Date.now() + 30 * 60 * 1000,
        }),
      });
      return json(result);
    } catch (error) {
      console.error('Could not authorize media upload', error);
      return json({ error: 'Could not start the upload. Try again.' }, 502);
    }
  },
};
