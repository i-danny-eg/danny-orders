import { useState } from 'react';
import { Check, KeyRound, Moon, Save, Sun } from 'lucide-react';
import { api, type Me, type Shop } from '../api';
import { formatDate, toAmountInput, toPiastres } from '@/lib/format';
import { getTheme, setTheme } from '../theme';
import { Field, useToast } from '../components/ui';

export default function Settings({ me, onMeChange }: { me: Me; onMeChange: (me: Me) => void }) {
  const toast = useToast();
  const [name, setName] = useState(me.shop.name);
  const [phone, setPhone] = useState(me.shop.phone);
  const [shipping, setShipping] = useState(toAmountInput(me.shop.default_shipping));
  const [savingShop, setSavingShop] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [theme, setThemeState] = useState(getTheme);

  const saveShop = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.push('اسم المحل قصير جدًا.', 'error');
      return;
    }
    setSavingShop(true);
    try {
      const result = await api<{ shop: Shop }>('/shop', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), default_shipping: shipping || '0' }),
      });
      onMeChange({ ...me, shop: { ...me.shop, ...result.shop } });
      toast.push('تم حفظ بيانات المحل.');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نحفظ البيانات.', 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      toast.push('كلمة المرور الجديدة لازم تكون ٨ حروف على الأقل.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api('/shop/password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast.push('تم تغيير كلمة المرور.');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نغيّر كلمة المرور.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const changeTheme = (next: 'light' | 'dark') => {
    setTheme(next);
    setThemeState(next);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">الإعدادات</h1>
          <p className="page-sub">بيانات المحل بتظهر في رسائل التأكيد اللي بتتبعت للعملاء.</p>
        </div>
      </header>

      <section className="card card-pad">
        <div className="card-head">
          <h2>بيانات المحل</h2>
        </div>
        <form onSubmit={saveShop} className="form-grid" style={{ maxWidth: 640 }}>
          <Field label="اسم المحل" htmlFor="shop-name" required hint="الاسم ده اللي بيظهر في رسالة التأكيد للعميل.">
            <input id="shop-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>

          <Field label="رقم المحل" htmlFor="shop-phone" hint="رقم للتواصل مع العملاء، اختياري.">
            <input
              id="shop-phone"
              className="input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              dir="ltr"
              placeholder="01012345678"
            />
          </Field>

          <Field
            label="مصاريف الشحن الافتراضية (ج.م)"
            htmlFor="shop-shipping"
            hint="بتتحط لوحدها في أي طلب جديد، وتقدر تغيّرها لكل طلب."
          >
            <input
              id="shop-shipping"
              className="input"
              type="number"
              min={0}
              step="0.01"
              value={shipping}
              onChange={(e) => setShipping(e.target.value)}
              inputMode="decimal"
            />
          </Field>

          <div>
            <button type="submit" className="btn btn-primary" disabled={savingShop}>
              {savingShop ? <span className="spinner" /> : <Save size={18} />}
              حفظ البيانات
            </button>
          </div>
        </form>
      </section>

      <section className="card card-pad">
        <div className="card-head">
          <h2>الشكل</h2>
          <span className="muted small">الوضع الليلي بيشتغل على طول مع اختيارك</span>
        </div>
        <div className="theme-options">
          <button
            type="button"
            className={`theme-option${theme === 'light' ? ' is-active' : ''}`}
            onClick={() => changeTheme('light')}
            aria-pressed={theme === 'light'}
          >
            <Sun size={18} />
            نهاري
            {theme === 'light' && <Check size={16} />}
          </button>
          <button
            type="button"
            className={`theme-option${theme === 'dark' ? ' is-active' : ''}`}
            onClick={() => changeTheme('dark')}
            aria-pressed={theme === 'dark'}
          >
            <Moon size={18} />
            ليلي
            {theme === 'dark' && <Check size={16} />}
          </button>
        </div>
      </section>

      <section className="card card-pad">
        <div className="card-head">
          <h2>كلمة المرور</h2>
          <span className="muted small">غيّرها لو حسّيت إن حد عرفها</span>
        </div>
        <form onSubmit={savePassword} className="form-grid" style={{ maxWidth: 640 }}>
          <Field label="كلمة المرور الحالية" htmlFor="current-password">
            <input
              id="current-password"
              className="input"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Field label="كلمة المرور الجديدة" htmlFor="new-password" hint="٨ حروف على الأقل.">
            <input
              id="new-password"
              className="input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <div>
            <button type="submit" className="btn btn-outline" disabled={savingPassword}>
              {savingPassword ? <span className="spinner" /> : <KeyRound size={18} />}
              تغيير كلمة المرور
            </button>
          </div>
        </form>
      </section>

      <section className="card card-pad">
        <div className="card-head">
          <h2>الحساب</h2>
        </div>
        <dl className="meta-list">
          <div>
            <dt>الإيميل</dt>
            <dd dir="ltr">{me.user.email}</dd>
          </div>
          <div>
            <dt>الاسم</dt>
            <dd>{me.user.name || '—'}</dd>
          </div>
          <div>
            <dt>حالة الحساب</dt>
            <dd>نشط</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
