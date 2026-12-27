import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, MessageCircle, Save, Trash2 } from 'lucide-react';
import { api, type Me, type Order } from '../api';
import { navigate } from '../router';
import {
  confirmationMessage,
  formatDateTime,
  formatMoney,
  GOVERNORATES,
  STATUSES,
  STATUS_HINTS,
  STATUS_LABELS,
  toAmountInput,
  toPiastres,
  whatsappLink,
  type OrderStatus,
} from '@/lib/format';
import { ErrorNotice, Field, Modal, Skeleton, StatusBadge, useConfirm, useToast } from '../components/ui';

type FormState = {
  customer_name: string;
  customer_phone: string;
  product: string;
  qty: string;
  price: string;
  shipping: string;
  governorate: string;
  address: string;
  notes: string;
};

const emptyForm = (shipping: number): FormState => ({
  customer_name: '',
  customer_phone: '',
  product: '',
  qty: '1',
  price: '',
  shipping: toAmountInput(shipping),
  governorate: '',
  address: '',
  notes: '',
});

export default function OrderForm({ me, orderId }: { me: Me; orderId?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const isEdit = Boolean(orderId);

  const [form, setForm] = useState<FormState>(() => emptyForm(me.shop.default_shipping));
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<Order | null>(null);

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    setLoading(true);
    api<{ order: Order }>(`/orders/${orderId}`)
      .then(({ order: found }) => {
        if (!alive) return;
        setOrder(found);
        setForm({
          customer_name: found.customer_name,
          customer_phone: found.customer_phone,
          product: found.product,
          qty: String(found.qty),
          price: toAmountInput(found.price),
          shipping: toAmountInput(found.shipping),
          governorate: found.governorate,
          address: found.address,
          notes: found.notes,
        });
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'حصلت مشكلة.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [orderId]);

  const total = useMemo(
    () => Math.max(0, Number(form.qty) || 0) * toPiastres(form.price) + toPiastres(form.shipping),
    [form.qty, form.price, form.shipping]
  );

  const set =
    (key: keyof FormState) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setForm((current) => ({ ...current, [key]: event.target.value }));
      setFieldErrors((current) => ({ ...current, [key]: '' }));
    };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (form.customer_name.trim().length < 2) errors.customer_name = 'اكتب اسم العميل.';
    if (form.customer_phone.replace(/\D/g, '').length < 9) errors.customer_phone = 'رقم الموبايل غير مكتمل.';
    if (!form.product.trim()) errors.product = 'اكتب اسم المنتج.';
    if (!(Number(form.qty) >= 1)) errors.qty = 'الكمية لازم تكون ١ على الأقل.';
    if (!form.price.trim() || toPiastres(form.price) <= 0) errors.price = 'اكتب سعر المنتج.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) {
      toast.push('في بيانات ناقصة في الطلب.', 'error');
      return;
    }
    setSaving(true);
    const payload = {
      customer_name: form.customer_name.trim(),
      customer_phone: form.customer_phone.trim(),
      product: form.product.trim(),
      qty: Number(form.qty),
      price: form.price,
      shipping: form.shipping || '0',
      governorate: form.governorate,
      address: form.address.trim(),
      notes: form.notes.trim(),
    };

    try {
      if (isEdit && orderId) {
        const result = await api<{ order: Order }>(`/orders/${orderId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setOrder(result.order);
        toast.push(`تم حفظ تعديلات الطلب #${result.order.order_no}.`);
        navigate('/app/orders');
      } else {
        const result = await api<{ order: Order }>('/orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setCreated(result.order);
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نحفظ الطلب.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status: OrderStatus) => {
    if (!order) return;
    try {
      const result = await api<{ order: Order }>(`/orders/${order.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setOrder(result.order);
      toast.push(`الحالة بقت «${STATUS_LABELS[status]}».`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نغيّر الحالة.', 'error');
    }
  };

  const remove = async () => {
    if (!order) return;
    const ok = await confirm({
      title: `حذف الطلب #${order.order_no}؟`,
      message: 'الطلب هيتشال نهائيًا ومش هينفع نرجّعه.',
      confirmLabel: 'احذف الطلب',
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/orders/${order.id}`, { method: 'DELETE' });
      toast.push(`الطلب #${order.order_no} اتحذف.`);
      navigate('/app/orders');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نحذف الطلب.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="page">
        <Skeleton height={30} width="35%" />
        <div style={{ height: 16 }} />
        <div className="card card-pad" style={{ display: 'grid', gap: 14 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} height={46} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <ErrorNotice message={error} onRetry={() => window.location.reload()} />
        <button type="button" className="btn btn-outline" onClick={() => navigate('/app/orders')}>
          رجوع للطلبات
        </button>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <button type="button" className="back-link" onClick={() => navigate('/app/orders')}>
            <ArrowRight size={16} />
            الطلبات
          </button>
          <h1 className="page-title">{isEdit && order ? `طلب #${order.order_no}` : 'طلب جديد'}</h1>
          <p className="page-sub">
            {isEdit && order
              ? `اتضاف ${formatDateTime(order.created_at)}`
              : 'اكتب بيانات الطلب زي ما العميل بعتها. الإجمالي بيتحسب لوحده.'}
          </p>
        </div>
        {isEdit && order && (
          <div className="page-actions">
            <a
              className="btn btn-whatsapp"
              href={whatsappLink(order.customer_phone, confirmationMessage(order, me.shop.name))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} />
              رسالة تأكيد
            </a>
            <button type="button" className="btn btn-soft-danger" onClick={remove}>
              <Trash2 size={18} />
              حذف
            </button>
          </div>
        )}
      </header>

      {isEdit && order && (
        <section className="card card-pad" aria-label="حالة الطلب">
          <div className="card-head">
            <h2>حالة الطلب</h2>
            <StatusBadge status={order.status} />
          </div>
          <div className="status-options">
            {STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                className={`status-option${order.status === status ? ' is-active' : ''}`}
                onClick={() => changeStatus(status)}
                aria-pressed={order.status === status}
              >
                <strong>{STATUS_LABELS[status]}</strong>
                <span>{STATUS_HINTS[status]}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <form className="card card-pad order-form" onSubmit={save} noValidate>
        <div className="form-grid">
          <Field label="اسم العميل" htmlFor="customer_name" required error={fieldErrors.customer_name}>
            <input
              id="customer_name"
              className="input"
              value={form.customer_name}
              onChange={set('customer_name')}
              placeholder="مثال: منى عبد الرحمن"
              aria-invalid={Boolean(fieldErrors.customer_name)}
              autoComplete="name"
            />
          </Field>

          <Field
            label="رقم الموبايل"
            htmlFor="customer_phone"
            required
            error={fieldErrors.customer_phone}
            hint="اكتبه زي ما هو، واتساب هيتعرف عليه لوحده."
          >
            <input
              id="customer_phone"
              className="input"
              value={form.customer_phone}
              onChange={set('customer_phone')}
              placeholder="01012345678"
              inputMode="tel"
              dir="ltr"
              aria-invalid={Boolean(fieldErrors.customer_phone)}
              autoComplete="tel"
            />
          </Field>

          <Field label="المنتج" htmlFor="product" required error={fieldErrors.product}>
            <input
              id="product"
              className="input"
              value={form.product}
              onChange={set('product')}
              placeholder="مثال: تيشيرت قطن أوفر سايز"
              aria-invalid={Boolean(fieldErrors.product)}
            />
          </Field>

          <div className="form-row">
            <Field label="الكمية" htmlFor="qty" required error={fieldErrors.qty}>
              <input
                id="qty"
                className="input"
                type="number"
                min={1}
                step={1}
                value={form.qty}
                onChange={set('qty')}
                inputMode="numeric"
                aria-invalid={Boolean(fieldErrors.qty)}
              />
            </Field>

            <Field label="سعر الوحدة (ج.م)" htmlFor="price" required error={fieldErrors.price}>
              <input
                id="price"
                className="input"
                type="number"
                min={0}
                step="0.01"
                value={form.price}
                onChange={set('price')}
                inputMode="decimal"
                placeholder="0"
                aria-invalid={Boolean(fieldErrors.price)}
              />
            </Field>

            <Field label="مصاريف الشحن (ج.م)" htmlFor="shipping">
              <input
                id="shipping"
                className="input"
                type="number"
                min={0}
                step="0.01"
                value={form.shipping}
                onChange={set('shipping')}
                inputMode="decimal"
                placeholder="0"
              />
            </Field>
          </div>

          <Field label="المحافظة" htmlFor="governorate">
            <select id="governorate" className="select" value={form.governorate} onChange={set('governorate')}>
              <option value="">اختار المحافظة</option>
              {GOVERNORATES.map((gov) => (
                <option key={gov} value={gov}>
                  {gov}
                </option>
              ))}
            </select>
          </Field>

          <Field label="العنوان" htmlFor="address">
            <input
              id="address"
              className="input"
              value={form.address}
              onChange={set('address')}
              placeholder="الشارع، رقم العمارة، علامة مميزة"
            />
          </Field>

          <Field label="ملاحظات" htmlFor="notes" hint="أي تفاصيل إضافية من العميل: مقاس، لون، ميعاد تسليم.">
            <textarea id="notes" className="textarea" value={form.notes} onChange={set('notes')} rows={3} />
          </Field>
        </div>

        <div className="order-total">
          <div>
            <span className="muted small">الإجمالي</span>
            <strong className="order-total-value">{formatMoney(total)}</strong>
            <span className="muted small">
              {Number(form.qty) || 0} × {formatMoney(toPiastres(form.price))} + شحن{' '}
              {formatMoney(toPiastres(form.shipping))}
            </span>
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
            {saving ? <span className="spinner" /> : <Save size={18} />}
            {isEdit ? 'حفظ التعديلات' : 'حفظ الطلب'}
          </button>
        </div>
      </form>

      <Modal
        open={Boolean(created)}
        title="الطلب اتسجل"
        description={created ? `طلب #${created.order_no} لـ ${created.customer_name} — ${formatMoney(created.total)}` : ''}
        onClose={() => navigate('/app/orders')}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/app/orders')}>
              روح للطلبات
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setCreated(null);
                setForm(emptyForm(me.shop.default_shipping));
              }}
            >
              طلب تاني
            </button>
            {created && (
              <a
                className="btn btn-whatsapp"
                href={whatsappLink(created.customer_phone, confirmationMessage(created, me.shop.name))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} />
                ابعت التأكيد على واتساب
              </a>
            )}
          </>
        }
      >
        <p style={{ color: 'var(--body)', lineHeight: 1.8 }}>
          تقدر تبعت للعميل رسالة تأكيد جاهزة فيها تفاصيل الطلب والإجمالي بضغطة واحدة.
        </p>
      </Modal>
    </div>
  );
}
