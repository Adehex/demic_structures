import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { json, requireAdmin } from '../server/adminSession.js';

const contentPath = 'site-content.json';
const conflict = () => json({ error: 'The site was updated elsewhere. Copy any unsaved edits, then refresh before publishing.' }, 409);

function isSiteContent(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const content = value as Record<string, unknown>;
  return typeof content.company === 'object' && content.company !== null &&
    ['stats', 'projects', 'caseStudies', 'services', 'processSteps'].every((key) => Array.isArray(content[key]));
}

export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
    }
    if (request.method === 'POST') {
      const denied = requireAdmin(request);
      if (denied) return denied;
    }
    const token = process.env.CONTENT_BLOB_READ_WRITE_TOKEN;
    if (!token) {
      return json({ error: 'Connect the private Vercel Blob store to publish site updates.' }, 503);
    }

    try {
      const current = await get(contentPath, { access: 'private', useCache: false, token });
      if (request.method === 'GET') {
        if (!current?.stream) return json({ content: null, revision: null });
        const content = await new Response(current.stream).json();
        return json({ content, revision: current.blob.etag });
      }
      await current?.stream?.cancel();
      const body = await request.json().catch(() => null);
      if (!isSiteContent(body?.content) || (body.revision !== null && typeof body.revision !== 'string')) {
        return json({ error: 'Invalid site content.' }, 400);
      }
      const revision = current?.blob.etag ?? null;
      if (body.revision !== revision) return conflict();
      try {
        const saved = await put(contentPath, JSON.stringify(body.content), {
          access: 'private',
          token,
          contentType: 'application/json',
          allowOverwrite: revision !== null,
          ifMatch: revision ?? undefined,
        });
        return json({ success: true, revision: saved.etag });
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) return conflict();
        if (revision === null) {
          const created = await get(contentPath, { access: 'private', useCache: false, token });
          await created?.stream?.cancel();
          if (created) return conflict();
        }
        throw error;
      }
    } catch (error) {
      console.error('Could not read or publish site content', error);
      return json({ error: 'Could not access site storage. Try again.' }, 502);
    }
  },
};
