import { useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { api, ApiRequestError } from './api';
import { Logo } from './components/ui';

const BENEFITS = [
  'كل طلبات واتساب في مكان واحد بدل الشاتات والسكرين شوتات',
  'الإجمالي بيتحسب لوحده مع الشحن',
  'رسالة تأكيد جاهزة على واتساب بضغطة واحدة',
  'ملخص يومي وشهري وملف Excel للطلبات',
];

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const isSignup = mode === 'signup';

  const [shopName, setShopName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const errors: Record<string, string> = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) errors.email = 'اكتب إيميل صحيح.';
    if (password.length < (isSignup ? 8 : 1)) errors.password = isSignup ? 'كلمة المرور ٨ حروف على الأقل.' : 'اكتب كلمة المرور.';
    if (isSignup && shopName.trim().length < 2) errors.shop_name = 'اكتب اسم المحل.';
    setFieldError(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    try {
      const body = isSignup
        ? { shop_name: shopName.trim(), name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      await api(isSignup ? '/auth/signup' : '/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      const next = new URLSearchParams(window.location.search).get('next');
      window.location.href = next && next.startsWith('/app') ? next : '/app';
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'email_taken') {
        setFieldError({ email: 'الإيميل ده مستخدم بالفعل.' });
      }
      setError(err instanceof Error ? err.message : 'حصلت مشكلة. جرّب تاني.');
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-head">
          <a href="/" className="auth-logo" aria-label="Danny Orders">
            <Logo size={34} />
          </a>
          <h1>{isSignup ? 'ابدأ مجانًا' : 'تسجيل الدخول'}</h1>
          <p className="muted">
            {isSignup ? 'اعمل حساب محلك في دقيقة واحدة، من غير كارت بنكي.' : 'ادخل على حساب محلك وشوف طلباتك.'}
          </p>
        </div>

        {error && (
          <div className="notice notice-danger" role="alert">
            <ShieldCheck size={18} />
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={submit} className="auth-form" noValidate>
          {isSignup && (
            <>
              <div className="field">
                <label className="label" htmlFor="shop_name">
                  اسم المحل <span className="req">*</span>
                </label>
                <input
                  id="shop_name"
                  className="input"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="مثال: نور ستايل"
                  aria-invalid={Boolean(fieldError.shop_name)}
                  autoComplete="organization"
                />
                {fieldError.shop_name && <span className="field-error">{fieldError.shop_name}</span>}
              </div>

              <div className="field">
                <label className="label" htmlFor="name">
                  اسمك
                </label>
                <input
                  id="name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="اسم صاحب المحل"
                  autoComplete="name"
                />
              </div>
            </>
          )}

          <div className="field">
            <label className="label" htmlFor="email">
              الإيميل <span className="req">*</span>
            </label>
            <input
              id="email"
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@shop.com"
              dir="ltr"
              aria-invalid={Boolean(fieldError.email)}
              autoComplete="email"
            />
            {fieldError.email && <span className="field-error">{fieldError.email}</span>}
          </div>

          <div className="field">
            <label className="label" htmlFor="password">
              كلمة المرور <span className="req">*</span>
            </label>
            <div className="password-wrap">
              <input
                id="password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? '٨ حروف على الأقل' : 'كلمة المرور'}
                aria-invalid={Boolean(fieldError.password)}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fieldError.password && <span className="field-error">{fieldError.password}</span>}
          </div>

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? <span className="spinner" /> : null}
            {isSignup ? 'اعمل الحساب' : 'دخول'}
            {!busy && <ArrowLeft size={18} />}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'عندك حساب بالفعل؟' : 'لسه معملتش حساب؟'}{' '}
          <a href={isSignup ? '/login' : '/signup'}>{isSignup ? 'تسجيل الدخول' : 'ابدأ مجانًا'}</a>
        </p>

        <p className="auth-terms">
          {isSignup ? 'بإنشاء الحساب أنت موافق على ' : 'باستخدامك الخدمة أنت موافق على '}
          <a href="/terms">الشروط</a> و <a href="/privacy">سياسة الخصوصية</a>.
        </p>
      </div>

      <aside className="auth-aside" aria-label="مميزات Danny Orders">
        <div className="auth-aside-inner">
          <span className="auth-badge">
            <Sparkles size={15} />
            بديل منظم لدفتر الطلبات
          </span>
          <h2>طلبات واتساب، من غير ما تضيع.</h2>
          <p>
            Danny Orders بيلم كل طلب في مكان واحد: بيانات العميل، المنتج، الإجمالي، وحالة الطلب. وكل ده من
            متصفح الموبايل.
          </p>
          <ul className="auth-benefits">
            {BENEFITS.map((item) => (
              <li key={item}>
                <Check size={17} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="auth-note">
            <Smartphone size={16} />
            يشتغل على الموبايل ويتثبت كتطبيق
          </p>
        </div>
      </aside>
    </div>
  );
}
