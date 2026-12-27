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
import { resetEmail, sendMail } from '../email';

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

type Limit = { key: string; max: number };
const LOCK_MINUTES = 15;

async function lockedMinutes(db: Db, limits: Limit[]): Promise<number> {
  for (const limit of limits) {
    const row = await db
      .prepare('SELECT locked_until FROM login_attempts WHERE key = ?')
      .bind(limit.key)
      .first<{ locked_until: string | null }>();
    if (row?.locked_until) {
      const until = new Date(row.locked_until).getTime();
      if (until > Date.now()) return Math.max(1, Math.ceil((until - Date.now()) / 60000));
    }
  }
  return 0;
}

async function recordFailure(db: Db, limits: Limit[]) {
  const now = new Date();
  for (const limit of limits) {
    const row = await db
      .prepare('SELECT failures, window_start FROM login_attempts WHERE key = ?')
      .bind(limit.key)
      .first<{ failures: number; window_start: string }>();
    if (!row) {
      await db
        .prepare('INSERT INTO login_attempts (key, failures, window_start, locked_until) VALUES (?, 1, ?, NULL)')
        .bind(limit.key, now.toISOString())
        .run();
      continue;
    }
    const withinWindow = now.getTime() - new Date(row.window_start).getTime() < LOCK_MINUTES * 60000;
    const failures = (withinWindow ? row.failures : 0) + 1;
    const locked = failures >= limit.max;
    await db
      .prepare('UPDATE login_attempts SET failures = ?, window_start = ?, locked_until = ? WHERE key = ?')
      .bind(locked ? 0 : failures, withinWindow ? row.window_start : now.toISOString(), locked ? new Date(now.getTime() + LOCK_MINUTES * 60000).toISOString() : null, limit.key)
      .run();
  }
}

async function clearFailures(db: Db, limits: Limit[]) {
  for (const limit of limits) {
    await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(limit.key).run();
  }
}

function clientIp(c: any): string {
  return c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'unknown';
}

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
  const limits: Limit[] = [
    { key: `email:${parsed.data.email}`, max: 5 },
    { key: `ip:${clientIp(c)}`, max: 20 },
  ];
  const lockedFor = await lockedMinutes(db, limits);
  if (lockedFor > 0) {
    throw new ApiError(
      429,
      'too_many_attempts',
      `محاولات دخول كتير على الحساب ده. جرّب تاني بعد ${lockedFor} دقيقة، أو استخدم «نسيت كلمة المرور».`
    );
  }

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

  if (!row) {
    await recordFailure(db, limits);
    throw new ApiError(401, 'invalid_credentials', 'الإيميل أو كلمة المرور غير صحيحة.');
  }

  const { hash } = await hashPassword(parsed.data.password, row.salt);
  if (!safeEqual(hash, row.password_hash)) {
    await recordFailure(db, limits);
    throw new ApiError(401, 'invalid_credentials', 'الإيميل أو كلمة المرور غير صحيحة.');
  }

  await clearFailures(db, limits);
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

/**
 * One-tap demo: signs a visitor straight into the demo shop so they can try the
 * product without a signup. The demo account owns only demo data.
 */
const DEMO_EMAIL = 'demo@dannyhub.cc.cd';

auth.post('/demo', async (c) => {
  const db = coreDb(c.env);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.shop_id, s.name AS shop_name, s.phone AS shop_phone,
              s.default_shipping, s.onboarded
       FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.email = ?`
    )
    .bind(DEMO_EMAIL)
    .first<{
      id: string;
      email: string;
      name: string;
      shop_id: string;
      shop_name: string;
      shop_phone: string;
      default_shipping: number;
      onboarded: number;
    }>();

  if (!row) throw new ApiError(503, 'demo_unavailable', 'النسخة التجريبية مش متاحة دلوقتي. جرّب تاني بعد شوية.');

  const token = await createSession(db, row.id, row.shop_id);
  setSessionCookie(c, token);

  return c.json({
    demo: true,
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

const forgotSchema = z.object({ email: emailSchema });

auth.post('/forgot', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = forgotSchema.safeParse(body);
  const generic = {
    ok: true,
    message: 'لو الإيميل ده مسجّل عندنا، هيوصلك لينك لإعادة تعيين كلمة المرور خلال دقايق.',
  };
  if (!parsed.success) return c.json(generic);

  const email = parsed.data.email;
  const db = coreDb(c.env);
  const limits: Limit[] = [
    { key: `forgot:${email}`, max: 3 },
    { key: `forgotip:${clientIp(c)}`, max: 10 },
  ];
  if ((await lockedMinutes(db, limits)) > 0) return c.json(generic);

  const row = await db
    .prepare(
      `SELECT u.id, u.shop_id, s.name AS shop_name FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.email = ?`
    )
    .bind(email)
    .first<{ id: string; shop_id: string; shop_name: string }>();

  if (!row) return c.json(generic);

  await recordFailure(db, limits);

  const token = newSessionToken();
  const tokenHash = await sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 60 * 60 * 1000);

  await db.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(row.id).run();
  await db
    .prepare('INSERT INTO password_resets (token_hash, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)')
    .bind(tokenHash, row.id, expires.toISOString(), now.toISOString())
    .run();

  const link = `${new URL(c.req.url).origin}/reset?token=${token}`;
  const mail = resetEmail(row.shop_name, link);
  const sent = await sendMail(c.env, {
    to: email,
    subject: 'إعادة تعيين كلمة المرور — Danny Orders',
    html: mail.html,
    text: mail.text,
  });
  if (!sent.ok) console.error('reset_email_failed', sent.detail);

  const debugKey = c.env.SEED_KEY;
  if (debugKey && c.req.header('x-debug-key') === debugKey) {
    return c.json({ ...generic, debug: { sent: sent.ok, detail: sent.detail ?? null, link } });
  }

  return c.json(generic);
});

const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, 'كلمة المرور الجديدة لازم تكون ٨ حروف على الأقل').max(200),
});

auth.post('/reset', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_input', parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة.');
  }

  const db = coreDb(c.env);
  const tokenHash = await sha256(parsed.data.token);
  const row = await db
    .prepare('SELECT user_id, expires_at, used FROM password_resets WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: string; used: number }>();

  if (!row || row.used || new Date(row.expires_at).getTime() < Date.now()) {
    throw new ApiError(
      400,
      'invalid_token',
      'لينك إعادة التعيين غير صالح أو انتهت صلاحيته. اطلب لينك جديد من صفحة «نسيت كلمة المرور».'
    );
  }

  const fresh = await hashPassword(parsed.data.password);
  await db
    .prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?')
    .bind(fresh.hash, fresh.salt, row.user_id)
    .run();
  await db.prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ?').bind(tokenHash).run();
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id).run();

  return c.json({ ok: true, message: 'كلمة المرور اتغيّرت. تقدر تسجل الدخول بيها دلوقتي.' });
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
