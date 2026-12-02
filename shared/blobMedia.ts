import type { MediaItem } from '../src/types/media.js';

const mediaTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
};

export const MEDIA_PREFIX = 'media/';
export const MAX_BLOB_UPLOAD_BYTES = 100 * 1024 * 1024;

export function mediaPath(file: File, originalName: string) {
  const extension = Object.keys(mediaTypes).find((ext) => mediaTypes[ext] === file.type);
  if (!extension) throw new Error(`“${originalName}” has an unsupported file format.`);
  const filename = originalName.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'upload';
  return `${MEDIA_PREFIX}${crypto.randomUUID()}/${filename}.${extension}`;
}

export function mediaPathInfo(pathname: string) {
  const match = pathname.match(/^media\/[a-f0-9-]{36}\/([a-zA-Z0-9_-]{1,120}\.([a-z0-9]+))$/);
  if (!match || !Object.prototype.hasOwnProperty.call(mediaTypes, match[2])) return null;
  return { filename: match[1], mimeType: mediaTypes[match[2]] };
}

export function blobMediaItem(blob: { pathname: string; url: string; size: number; uploadedAt: Date }): MediaItem | null {
  const info = mediaPathInfo(blob.pathname);
  if (!info) return null;
  return {
    ...info,
    id: blob.pathname,
    originalName: info.filename,
    url: blob.url,
    size: blob.size,
    type: info.mimeType.startsWith('video/') ? 'video' : 'image',
    uploadedAt: blob.uploadedAt.toISOString(),
    provider: 'vercel-blob',
  };
}
