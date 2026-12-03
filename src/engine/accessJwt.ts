interface AccessJwtHeader {
  alg?: string;
  kid?: string;
}

interface AccessJwtPayload {
  aud?: string | string[];
  email?: string;
  exp?: number;
  iss?: string;
  iat?: number;
  nbf?: number;
}

interface Jwk extends JsonWebKey {
  kid?: string;
}

interface CertsCache {
  fetchedAt: number;
  keys: Map<string, CryptoKey>;
}

const CERTS_TTL_MS = 60 * 60 * 1000;
let certsCache: CertsCache | null = null;

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const normalized = value.replace(/=+$/, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of normalized) {
    const index = alphabet.indexOf(character);
    if (index === -1) throw new Error('Base64url inválido.');
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  const output = new Uint8Array(bytes.length);
  output.set(bytes);
  return output;
}

function decodeJson<T>(segment: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(segment))) as T;
}

async function loadKeys(teamDomain: string): Promise<Map<string, CryptoKey>> {
  if (certsCache && Date.now() - certsCache.fetchedAt < CERTS_TTL_MS) {
    return certsCache.keys;
  }
  const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error('Não foi possível obter as chaves do Access.');
  const body = (await response.json()) as { keys?: Jwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    keys.set(jwk.kid, key);
  }
  certsCache = { fetchedAt: Date.now(), keys };
  return keys;
}

export interface AccessIdentity {
  email?: string;
}

export async function verifyAccessJwt(
  token: string,
  teamDomain: string,
  audiences: string[]
): Promise<AccessIdentity | null> {
  if (audiences.length === 0) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: AccessJwtHeader;
  let payload: AccessJwtPayload;
  try {
    header = decodeJson<AccessJwtHeader>(parts[0]);
    payload = decodeJson<AccessJwtPayload>(parts[1]);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;
  if (payload.iss !== `https://${teamDomain}`) return null;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 60) return null;
  const tokenAudiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.some((audience) => tokenAudiences.includes(audience))) return null;

  let keys: Map<string, CryptoKey>;
  try {
    keys = await loadKeys(teamDomain);
  } catch {
    return null;
  }
  const key = keys.get(header.kid);
  if (!key) return null;

  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );
  if (!valid) return null;

  return payload.email ? { email: payload.email } : {};
}
