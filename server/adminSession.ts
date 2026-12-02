import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const cookieName = '__Host-demic-admin';
const sessionSeconds = 8 * 60 * 60;
const minPasscodeLength = 8;
const passcode = () => process.env.ADMIN_PASSCODE?.trim() ?? '';
const hasPasscode = () => passcode().length >= minPasscodeLength;
const missingPasscode = () => json({
  error: `Set ADMIN_PASSCODE on Vercel to a passcode of at least ${minPasscodeLength} characters.`,
}, 503);
const digest = (value: string) => createHash('sha256').update(value).digest();
const signature = (expiry: string) => createHmac('sha256', passcode()).update(expiry).digest('hex');

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers: responseHeaders });
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return origin === null || origin === new URL(request.url).origin;
}

export function isAdmin(request: Request) {
  const token = request.headers.get('cookie')?.split(';').map((value) => value.trim())
    .find((value) => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const parts = token?.match(/^(\d+)\.([a-f\d]{64})$/);
  return Boolean(hasPasscode() && parts && Number(parts[1]) > Date.now() / 1000 &&
    timingSafeEqual(Buffer.from(parts[2], 'hex'), Buffer.from(signature(parts[1]), 'hex')));
}

export function requireAdmin(request: Request) {
  if (!hasPasscode()) return missingPasscode();
  if (!isSameOrigin(request)) return json({ error: 'This request must come from the portal.' }, 403);
  if (!isAdmin(request)) return json({ error: 'Your session expired. Sign in again and retry.' }, 401);
}

function sessionCookie(token: string, maxAge: number) {
  return `${cookieName}=${token}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Strict`;
}

export async function adminSession(request: Request) {
  if (!hasPasscode()) return missingPasscode();
  if (!isSameOrigin(request)) return json({ error: 'This request must come from the portal.' }, 403);
  if (request.method === 'GET') return json({ authenticated: isAdmin(request) });
  if (request.method === 'DELETE') return json({ authenticated: false }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST, DELETE' });

  const body = await request.json().catch(() => null);
  if (typeof body?.passcode !== 'string' || !timingSafeEqual(digest(body.passcode.trim()), digest(passcode()))) {
    return json({ error: 'That passcode isn’t right. Check with your administrator.' }, 401);
  }
  const expiry = String(Math.floor(Date.now() / 1000) + sessionSeconds);
  return json({ authenticated: true }, 200, {
    'Set-Cookie': sessionCookie(`${expiry}.${signature(expiry)}`, sessionSeconds),
  });
}
