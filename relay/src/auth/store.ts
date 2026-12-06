// In-memory stores. The relay is stateless by design (no database): a
// restart signs everyone out, which is acceptable for a tool used a few
// times per customer delivery. Run ONE replica (see the Helm chart).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');
export const sha256 = (value: string): string => createHash('sha256').update(value).digest('base64url');

export function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export class TtlStore<V> {
  private readonly items = new Map<string, { value: V; expiresAt: number }>();
  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  set(key: string, value: V): void {
    this.sweep();
    this.items.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  get(key: string): V | undefined {
    const hit = this.items.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= this.now()) {
      this.items.delete(key);
      return undefined;
    }
    return hit.value;
  }

  /** Single-use read. */
  take(key: string): V | undefined {
    const value = this.get(key);
    this.items.delete(key);
    return value;
  }

  delete(key: string): void {
    this.items.delete(key);
  }

  private sweep(): void {
    const t = this.now();
    for (const [k, v] of this.items) if (v.expiresAt <= t) this.items.delete(k);
  }
}

export interface OAuthTransaction {
  codeVerifier: string;
  nonce: string;
  openerOrigin: string; // exact http(s) origin, or 'null'
  requestId: string;
}

export interface Session {
  homeAccountId: string;
  displayName?: string;
  userPrincipalName?: string;
}

export interface AuthStores {
  transactions: TtlStore<OAuthTransaction>;
  handleCodes: TtlStore<string>; // handle code -> raw session token
  sessions: TtlStore<Session>; // sha256(session token) -> session
}

export function createAuthStores(now: () => number = Date.now): AuthStores {
  return {
    transactions: new TtlStore(10 * 60_000, now),
    handleCodes: new TtlStore(60_000, now),
    sessions: new TtlStore(8 * 60 * 60_000, now),
  };
}
