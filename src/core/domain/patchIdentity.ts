import { createHash } from 'node:crypto';
import type { FileChange } from '../ports/triagePorts';

export function sha256(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

/** Canonical order independent of locale, exact UTF-8 bytes, no ambiguous separators. */
export function patchIdentity(files: FileChange[]): string {
  const ordered = [...files].sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (!ordered.length || new Set(ordered.map(f=>f.path)).size !== ordered.length) throw new Error('Patch vazio ou duplicado.');
  return sha256(JSON.stringify(ordered.map(f=>[f.path,f.content])));
}
