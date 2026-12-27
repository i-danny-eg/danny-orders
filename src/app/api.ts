export type Order = {
  id: string;
  order_no: number;
  customer_name: string;
  customer_phone: string;
  customer_phone_norm: string;
  product: string;
  qty: number;
  price: number;
  shipping: number;
  total: number;
  address: string;
  governorate: string;
  notes: string;
  status: string;
  created_at: string;
  created_date: string;
  updated_at: string;
};

export type Shop = {
  id: string;
  name: string;
  phone: string;
  default_shipping: number;
  onboarded: number;
};

export type User = { id: string; email: string; name: string };

export type Me = { user: User; shop: Shop };

export type OrdersResponse = {
  orders: Order[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  counts: Record<string, number>;
};

export type Customer = {
  phone: string;
  name: string;
  phone_display: string;
  orders_count: number;
  total_spent: number;
  last_order_at: string;
  last_order_date: string;
};

export type Stats = {
  today: { orders: number; sales: number };
  month: { orders: number; sales: number };
  pending: number;
  cancelled: number;
  series: { date: string; orders: number; sales: number }[];
  recent: Order[];
  date: string;
};

export class ApiRequestError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      headers: options.body ? { 'content-type': 'application/json' } : undefined,
      ...options,
    });
  } catch {
    throw new ApiRequestError(0, 'network', 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.');
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = data?.error;
    throw new ApiRequestError(
      response.status,
      error?.code || 'error',
      error?.message || 'حصلت مشكلة. جرّب تاني.'
    );
  }

  return data as T;
}

export function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}
