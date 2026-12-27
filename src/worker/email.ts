import type { Env } from './lib';

type Mail = { to: string; subject: string; html: string; text: string };

const FROM_EMAIL = 'hello@dannyhub.cc.cd';
const FROM_NAME = 'Danny Orders';

function brevoPayload(mail: Mail) {
  return {
    sender: { name: FROM_NAME, email: FROM_EMAIL },
    to: [{ email: mail.to }],
    subject: mail.subject,
    htmlContent: mail.html,
    textContent: mail.text,
  };
}

/**
 * Sends transactional email.
 * Primary path: Cloudflare Email Routing binding (EMAIL).
 * Fallback: Brevo HTTP API when BREVO_API_KEY is configured.
 */
export async function sendMail(env: Env, mail: Mail): Promise<{ ok: boolean; detail?: string }> {
  if (env.EMAIL) {
    try {
      await env.EMAIL.send({
        to: mail.to,
        from: { email: FROM_EMAIL, name: FROM_NAME },
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
      return { ok: true };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (!env.BREVO_API_KEY) return { ok: false, detail };
    }
  }

  if (env.BREVO_API_KEY) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(brevoPayload(mail)),
    });
    if (!response.ok) {
      return { ok: false, detail: `${response.status} ${await response.text()}` };
    }
    return { ok: true };
  }

  return { ok: false, detail: 'no_email_transport' };
}

export function resetEmail(shopName: string, link: string) {
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f6f7f9;padding:32px 16px;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e6e8ed;border-radius:16px">
    <tr><td style="padding:28px 28px 8px">
      <div style="font-size:15px;color:#0a0f1c;font-weight:700">Danny Orders</div>
    </td></tr>
    <tr><td style="padding:0 28px 8px">
      <h1 style="margin:12px 0 0;font-size:20px;color:#0a0f1c;line-height:1.4">إعادة تعيين كلمة المرور</h1>
      <p style="margin:12px 0 0;font-size:14.5px;color:#4c5566;line-height:1.8">
        وصلنا طلب لإعادة تعيين كلمة المرور لحساب محل <strong style="color:#0a0f1c">${escapeHtml(shopName)}</strong>.
        دوس على الزرار تحت واختار كلمة مرور جديدة. اللينك صالح لمدة ساعة واحدة ومستخدم مرة واحدة بس.
      </p>
    </td></tr>
    <tr><td style="padding:20px 28px 8px">
      <a href="${link}" style="display:inline-block;background:#1b41d8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14.5px;padding:13px 22px;border-radius:10px">اختار كلمة مرور جديدة</a>
    </td></tr>
    <tr><td style="padding:8px 28px 28px">
      <p style="margin:14px 0 0;font-size:12.5px;color:#7c8496;line-height:1.8">
        لو مش انت اللي طلبت ده، متعملش حاجة. كلمة المرور الحالية هتفضل زي ما هي.
      </p>
      <p style="margin:10px 0 0;font-size:12px;color:#7c8496;word-break:break-all;direction:ltr;text-align:left">${link}</p>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    'Danny Orders — إعادة تعيين كلمة المرور',
    '',
    `وصلنا طلب لإعادة تعيين كلمة المرور لحساب محل ${shopName}.`,
    'افتح اللينك ده واختار كلمة مرور جديدة (صالح لمدة ساعة، ومرة واحدة):',
    link,
    '',
    'لو مش انت اللي طلبت ده، متعملش حاجة.',
  ].join('\n');

  return { html, text };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
