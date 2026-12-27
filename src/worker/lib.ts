import type { Context } from 'hono';

export type Env = {
  CORE: DurableObjectNamespace;
  SHOP: DurableObjectNamespace;
  ASSETS: Fetcher;
  EMAIL?: SendEmail;
  BREVO_API_KEY?: string;
  SEED_KEY?: string;
};

export type Session = {
  user_id: string;
  shop_id: string;
  email: string;
  name: string;
  shop_name: string;
};

export type AppContext = {
  Bindings: Env;
  Variables: { session: Session };
};

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const COOKIE = 'do_session';
export const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100_000;

export function randomId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return prefix + '_' + bytesToHex(bytes);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return { hash: bytesToHex(new Uint8Array(bits)), salt: bytesToHex(salt) };
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export function newSessionToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

/** Cairo-local calendar date (YYYY-MM-DD) and ISO instant for right now. */
export function cairoNow(): { iso: string; date: string; month: string } {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return { iso: now.toISOString(), date, month: date.slice(0, 7) };
}

export function cairoDateOf(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

/** "1,250.50" or 1250.5 -> piastres (125050) */
export function toPiastres(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * 100);
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.-]/g, '');
    const num = Number.parseFloat(cleaned);
    if (Number.isFinite(num)) return Math.round(num * 100);
  }
  return 0;
}

/** Normalise an Egyptian mobile number to 20XXXXXXXXXX for wa.me links. */
export function normalizePhone(raw: string): string {
  let digits = (raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return '20' + digits.slice(1);
  if (digits.length === 10 && digits.startsWith('1')) return '20' + digits;
  return digits;
}

export function ok<T>(c: Context, data: T, status = 200) {
  return c.json(data as object, status as never);
}
