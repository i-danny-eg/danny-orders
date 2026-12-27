export const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'جديد',
  confirmed: 'تم التأكيد',
  shipped: 'اتشحن',
  delivered: 'اتسلم',
  cancelled: 'اتلغى',
};

export const STATUS_HINTS: Record<OrderStatus, string> = {
  new: 'طلب لسه محتاج تأكيد',
  confirmed: 'اتأكد مع العميل',
  shipped: 'خرج مع الشحن',
  delivered: 'وصل للعميل',
  cancelled: 'اتلغى',
};

const numberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Piastres -> "1,250.50" */
export function formatNumber(piastres: number): string {
  return numberFormatter.format((piastres || 0) / 100);
}

/** Piastres -> "1,250.50 ج.م" */
export function formatMoney(piastres: number): string {
  return `${formatNumber(piastres)} ج.م`;
}

/** "1,250.5" or 1250.5 -> piastres */
export function toPiastres(value: string | number): number {
  const num = typeof value === 'number' ? value : Number.parseFloat(String(value).replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/** Piastres -> plain editable string, e.g. 125050 -> "1250.5" */
export function toAmountInput(piastres: number): string {
  const value = (piastres || 0) / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

const dateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Africa/Cairo',
});

const shortDateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Africa/Cairo',
});

const timeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Africa/Cairo',
});

export function formatDate(iso: string): string {
  if (!iso) return '';
  return dateFormatter.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  return shortDateFormatter.format(new Date(iso));
}

export function formatTime(iso: string): string {
  if (!iso) return '';
  return timeFormatter.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  if (!iso) return '';
  return `${formatDate(iso)} - ${formatTime(iso)}`;
}

export function relativeDay(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const dayKey = (x: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(x);
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86400000));
  const key = dayKey(d);
  if (key === today) return `النهاردة ${formatTime(iso)}`;
  if (key === yesterday) return `امبارح ${formatTime(iso)}`;
  return `${formatShortDate(iso)} - ${formatTime(iso)}`;
}

/** Normalise an Egyptian number for wa.me: 01012345678 -> 201012345678 */
export function normalizePhone(raw: string): string {
  let digits = (raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return '20' + digits.slice(1);
  if (digits.length === 10 && digits.startsWith('1')) return '20' + digits;
  return digits;
}

export function whatsappLink(phone: string, message?: string): string {
  const base = `https://wa.me/${normalizePhone(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function confirmationMessage(order: {
  customer_name: string;
  product: string;
  qty: number;
  total: number;
  shipping: number;
  address?: string;
  governorate?: string;
  order_no: number;
}, shopName: string): string {
  const lines = [
    `مرحبًا ${order.customer_name}،`,
    `بنأكد طلبك من ${shopName} — طلب رقم ${order.order_no}.`,
    ``,
    `المنتج: ${order.product}`,
    `الكمية: ${order.qty}`,
    order.shipping > 0 ? `الشحن: ${formatMoney(order.shipping)}` : `الشحن: مجاني`,
    `الإجمالي: ${formatMoney(order.total)}`,
  ];
  const place = [order.address, order.governorate].filter(Boolean).join('، ');
  if (place) lines.push(`العنوان: ${place}`);
  lines.push(``, `لو محتاج تعديل أي حاجة، رد على الرسالة دي.`);
  lines.push(`شكرًا لطلبك.`);
  return lines.join('\n');
}

export const GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الدقهلية',
  'الشرقية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'شمال سيناء',
  'جنوب سيناء',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
];
