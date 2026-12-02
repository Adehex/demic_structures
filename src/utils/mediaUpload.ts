import type { MediaConfig, MediaItem } from '../types/media';
import { requestJson } from './api';
import { blobMediaItem, MAX_BLOB_UPLOAD_BYTES, mediaPath } from '../../shared/blobMedia';
import { preparePhoto } from './image';

/**
 * Reads a File object into a base64 string
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read file ${file.name}`));
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1] || result;
      resolve(base64);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a file and returns a URL that can be saved with the site content.
 */
export async function uploadMediaFile(file: File, config?: MediaConfig): Promise<MediaItem> {
  if (!import.meta.env.DEV) {
    const prepared = file.type.startsWith('image/') ? await preparePhoto(file) : file;
    if (prepared.size === 0) throw new Error(`“${file.name}” is empty.`);
    if (prepared.size > MAX_BLOB_UPLOAD_BYTES) throw new Error(`“${file.name}” exceeds the 100 MB upload limit.`);
    const pathname = mediaPath(prepared, file.name);
    const multipart = prepared.size > 5 * 1024 * 1024;
    const { clientToken } = await requestJson<{ clientToken: string }>('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, multipart } }),
    });
    if (!clientToken) throw new Error('Could not authorize the upload. Try again.');
    const { put } = await import('@vercel/blob/client');
    const signal = AbortSignal.timeout(prepared.type.startsWith('image/') ? 45000 : 10 * 60 * 1000);
    let blob: Awaited<ReturnType<typeof put>>;
    try {
      blob = await put(pathname, prepared, {
        access: 'public',
        contentType: prepared.type,
        token: clientToken,
        multipart,
        abortSignal: signal,
      });
    } catch (error) {
      if (signal.aborted) throw new Error(`Uploading “${file.name}” timed out. Check your connection and try again.`);
      if (error instanceof TypeError) throw new Error('Could not reach media storage. Check your connection and try again.');
      throw error;
    }
    const item = blobMediaItem({ ...blob, size: prepared.size, uploadedAt: new Date() });
    if (!item) throw new Error('The upload returned an invalid media file.');
    return { ...item, originalName: file.name };
  }

  // 1. Cloudinary upload if configured
  if (config?.provider === 'cloudinary' && config.cloudinary?.cloudName && config.cloudinary?.uploadPreset) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', config.cloudinary.uploadPreset);

    const isVideo = file.type.startsWith('video/');
    const endpoint = `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/${isVideo ? 'video' : 'image'}/upload`;

    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Cloudinary upload failed');
    }

    const data = await res.json();
    const mediaItem: MediaItem = {
      id: 'med_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      filename: data.public_id + '.' + data.format,
      originalName: file.name,
      url: data.secure_url || data.url,
      mimeType: file.type,
      size: data.bytes || file.size,
      type: isVideo ? 'video' : 'image',
      uploadedAt: new Date().toISOString(),
      provider: 'cloudinary'
    };

    // Register with local database
    await requestJson('/api/media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mediaItem)
    });

    return mediaItem;
  }

  // 2. Default: Local Server Upload (/api/upload)
  const base64 = await fileToBase64(file);
  const payload = {
    originalName: file.name,
    mimeType: file.type,
    base64
  };

  const result = await requestJson<{ media: MediaItem }>('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  return result.media;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!+bytes) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}
