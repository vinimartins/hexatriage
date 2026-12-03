export const SESSION_COOKIE = 'hexatriage_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function toBase64Url(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const byte1 = bytes[index];
    const byte2 = bytes[index + 1];
    const byte3 = bytes[index + 2];
    output += alphabet[byte1 >> 2];
    output += alphabet[((byte1 & 0x03) << 4) | ((byte2 ?? 0) >> 4)];
    if (byte2 !== undefined) {
      output += alphabet[((byte2 & 0x0f) << 2) | ((byte3 ?? 0) >> 6)];
    }
    if (byte3 !== undefined) {
      output += alphabet[byte3 & 0x3f];
    }
  }
  return output;
}

export function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function importKey(adminToken: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(adminToken),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function signature(payload: string, adminToken: string): Promise<string> {
  const key = await importKey(adminToken);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toBase64Url(new Uint8Array(digest));
}

export async function signSession(adminToken: string, expiresAt: number): Promise<string> {
  const payload = `v1.${expiresAt}`;
  return `${payload}.${await signature(payload, adminToken)}`;
}

export async function verifySession(
  value: string | undefined,
  adminToken: string
): Promise<boolean> {
  if (!value || !adminToken) return false;
  const parts = value.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const expiresAt = Number(parts[1]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = await signature(`v1.${expiresAt}`, adminToken);
  return constantTimeEqual(expected, parts[2]);
}

export function readCookie(
  header: string | null | undefined,
  name: string
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return undefined;
}

export function sessionCookie(value: string, maxAge: number, secure: boolean): string {
  const attributes = [
    `${SESSION_COOKIE}=${value}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}
