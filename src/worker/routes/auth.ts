import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import {
  ApiError,
  COOKIE,
  SESSION_DAYS,
  cairoNow,
  hashPassword,
  newSessionToken,
  randomId,
  safeEqual,
  sha256,
  type AppContext,
  type Session,
} from '../lib';
import { coreDb, type Db } from '../db';

const auth = new Hono<AppContext>();

const emailSchema = z
  .string()
  .trim()
  .min(5)
  .max(190)
  .email()
  .transform((v) => v.toLowerCase());

const signupSchema = z.object({
  shop_name: z.string().trim().min(2, 'اسم المحل قصير جدًا').max(80),
  name: z.string().trim().max(80).optional().default(''),
  email: emailSchema,
  password: z.string().min(8, 'كلمة المرور لازم تكون ٨ حروف على الأقل').max(200),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

async function createSession(db: Db, userId: string, shopId: string) {
  const token = newSessionToken();
  const tokenHash = await sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, shop_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(tokenHash, userId, shopId, now.toISOString(), expires.toISOString())
    .run();
  return token;
}

export function setSessionCookie(c: any, token: string) {
  setCookie(c, COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

auth.post('/signup', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_input', parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة');
  }
  const { shop_name, name, email, password } = parsed.data;
  const db = coreDb(c.env);

  const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) throw new ApiError(409, 'email_taken', 'الإيميل ده مستخدم بالفعل. جرّب تسجيل الدخول.');

  const { hash, salt } = await hashPassword(password);
  const shopId = randomId('shop');
  const userId = randomId('user');
  const now = cairoNow().iso;

  await db.batch([
    db
      .prepare('INSERT INTO shops (id, name, phone, default_shipping, onboarded, created_at) VALUES (?, ?, ?, ?, 0, ?)')
      .bind(shopId, shop_name, '', 0, now),
    db
      .prepare(
        'INSERT INTO users (id, shop_id, email, name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(userId, shopId, email, name || shop_name, hash, salt, now),
  ]);

  const token = await createSession(db, userId, shopId);
  setSessionCookie(c, token);

  return c.json({
    user: { id: userId, email, name: name || shop_name },
    shop: { id: shopId, name: shop_name, phone: '', default_shipping: 0, onboarded: 0 },
  });
});

auth.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, 'invalid_input', 'اكتب الإيميل وكلمة المرور.');

  const db = coreDb(c.env);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.password_hash, u.salt, u.shop_id, s.name AS shop_name, s.phone AS shop_phone,
              s.default_shipping, s.onboarded
       FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.email = ?`
    )
    .bind(parsed.data.email)
    .first<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      salt: string;
      shop_id: string;
      shop_name: string;
      shop_phone: string;
      default_shipping: number;
      onboarded: number;
    }>();

  if (!row) throw new ApiError(401, 'invalid_credentials', 'الإيميل أو كلمة المرور غير صحيحة.');

  const { hash } = await hashPassword(parsed.data.password, row.salt);
  if (!safeEqual(hash, row.password_hash)) {
    throw new ApiError(401, 'invalid_credentials', 'الإيميل أو كلمة المرور غير صحيحة.');
  }

  const token = await createSession(db, row.id, row.shop_id);
  setSessionCookie(c, token);

  return c.json({
    user: { id: row.id, email: row.email, name: row.name },
    shop: {
      id: row.shop_id,
      name: row.shop_name,
      phone: row.shop_phone,
      default_shipping: row.default_shipping,
      onboarded: row.onboarded,
    },
  });
});

auth.post('/logout', async (c) => {
  const token = getCookie(c, COOKIE);
  if (token) {
    const tokenHash = await sha256(token);
    await coreDb(c.env).prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  deleteCookie(c, COOKIE, { path: '/' });
  return c.json({ ok: true });
});

/** Resolve the session for a request, or null. */
export async function readSession(c: any): Promise<Session | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const row = await coreDb(c.env).prepare(
    `SELECT s.user_id, s.shop_id, s.expires_at, u.email, u.name, sh.name AS shop_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN shops sh ON sh.id = s.shop_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      user_id: string;
      shop_id: string;
      expires_at: string;
      email: string;
      name: string;
      shop_name: string;
    }>();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await coreDb(c.env).prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {
    user_id: row.user_id,
    shop_id: row.shop_id,
    email: row.email,
    name: row.name,
    shop_name: row.shop_name,
  };
}

export default auth;
