import { STATUS_LABELS, type OrderStatus } from '@/lib/format';

type ExportRow = {
  order_no: number;
  created_at: string;
  created_date: string;
  customer_name: string;
  customer_phone: string;
  product: string;
  qty: number;
  price: number;
  shipping: number;
  total: number;
  address: string;
  governorate: string;
  notes: string;
  status: string;
};

/** Builds a real .xlsx workbook in the browser and triggers a download. */
export async function exportOrdersToExcel(rows: ExportRow[], shopName: string) {
  const XLSX = await import('xlsx');

  const data = rows.map((row) => ({
    'رقم الطلب': row.order_no,
    'التاريخ': row.created_date,
    'العميل': row.customer_name,
    'الموبايل': row.customer_phone,
    'المنتج': row.product,
    'الكمية': row.qty,
    'سعر الوحدة': row.price / 100,
    'الشحن': row.shipping / 100,
    'الإجمالي': row.total / 100,
    'المحافظة': row.governorate,
    'العنوان': row.address,
    'ملاحظات': row.notes,
    'الحالة': STATUS_LABELS[row.status as OrderStatus] ?? row.status,
  }));

  const sheet = XLSX.utils.json_to_sheet(data);
  sheet['!cols'] = [
    { wch: 10 },
    { wch: 12 },
    { wch: 20 },
    { wch: 16 },
    { wch: 26 },
    { wch: 8 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 30 },
    { wch: 26 },
    { wch: 14 },
  ];
  sheet['!dir'] = 'rtl';

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'الطلبات');

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const safeShop = shopName.replace(/[\\/:*?"<>|]/g, '').trim() || 'danny-orders';
  XLSX.writeFile(workbook, `${safeShop}-${today}.xlsx`, { compression: true });
}
