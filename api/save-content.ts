import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import { json, requireAdmin } from '../server/adminSession.js';

const contentPath = 'site-content.json';
const conflict = () => json({ error: 'A newer version is already published. Keep this tab open and copy your unsaved edits before refreshing.' }, 409);

function compareRevision(revision: string | null) {
  // Blob downloads may mark the same revision as weak when serving JSON.
  return revision === null ? null : revision.replace(/^W\//, '');
}

function readContent(token: string) {
  return get(contentPath, { access: 'private', useCache: false, token });
}

async function readWriteRevision(token: string) {
  try {
    const { etag } = await head(contentPath, { token });
    if (!etag || etag.startsWith('W/')) throw new Error('Blob storage did not supply a write revision.');
    return etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

function saved(revision: string) {
  return json({ success: true, revision: compareRevision(revision) });
}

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
      if (request.method === 'GET') {
        const current = await readContent(token);
        if (!current?.stream) return json({ content: null, revision: null });
        const content = await new Response(current.stream).json();
        return json({ content, revision: compareRevision(current.blob.etag) });
      }
      const body = await request.json().catch(() => null);
      if (!isSiteContent(body?.content) || (body.revision !== null && typeof body.revision !== 'string')) {
        return json({ error: 'Invalid site content.' }, 400);
      }
      const content = JSON.stringify(body.content);
      const revision = await readWriteRevision(token);
      if (compareRevision(body.revision) !== revision) {
        // The write precondition comes from metadata taken before this fresh read.
        const current = await readContent(token);
        if (!current?.stream) return conflict();
        if (await new Response(current.stream).text() === content) {
          return saved(current.blob.etag);
        }
        // Open editors can still send a revision obtained from the download response.
        if (!revision || body.revision === null || compareRevision(current.blob.etag) !== compareRevision(body.revision)) {
          return conflict();
        }
      }
      try {
        const published = await put(contentPath, content, {
          access: 'private',
          token,
          contentType: 'application/json',
          allowOverwrite: revision !== null,
          ifMatch: revision ?? undefined,
        });
        return saved(published.etag);
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError || revision === null) {
          const current = await readContent(token);
          if (current?.stream) {
            return await new Response(current.stream).text() === content
              ? saved(current.blob.etag)
              : conflict();
          }
          if (error instanceof BlobPreconditionFailedError) return conflict();
        }
        throw error;
      }
    } catch (error) {
      console.error('Could not read or publish site content', error);
      return json({ error: 'Could not access site storage. Try again.' }, 502);
    }
  },
};
