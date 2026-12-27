import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Inbox,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, queryString, type Me, type Order, type OrdersResponse } from '../api';
import { navigate } from '../router';
import {
  confirmationMessage,
  formatMoney,
  formatShortDate,
  formatTime,
  STATUSES,
  STATUS_LABELS,
  whatsappLink,
  type OrderStatus,
} from '@/lib/format';
import { EmptyState, ErrorNotice, StatusBadge, useConfirm, useToast } from '../components/ui';
import { exportOrdersToExcel } from '../export';

const NEXT_STATUS: Record<string, OrderStatus | null> = {
  new: 'confirmed',
  confirmed: 'shipped',
  shipped: 'delivered',
  delivered: null,
  cancelled: null,
};

const NEXT_LABEL: Record<string, string> = {
  new: 'تأكيد',
  confirmed: 'تم الشحن',
  shipped: 'تم التسليم',
};

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.9-4.44 9.9-9.9S17.5 2 12.04 2Zm0 18.02c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.05-.2-.31a8.13 8.13 0 0 1-1.25-4.35c0-4.49 3.65-8.14 8.14-8.14s8.14 3.65 8.14 8.14-3.65 8.22-8.04 8.22Zm4.47-6.1c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.55.12-.16.24-.63.79-.77.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.32-.75-1.8-.2-.47-.4-.41-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

export default function Orders({ me }: { me: Me }) {
  const toast = useToast();
  const confirm = useConfirm();

  const initialQuery = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('q') ?? '';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [search, setSearch] = useState(initialQuery);
  const [status, setStatus] = useState<string>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<OrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await api<OrdersResponse>(
        `/orders${queryString({ q: search, status, from, to, page, limit: 20 })}`
      );
      if (id === requestId.current) setData(result);
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : 'حصلت مشكلة.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [search, status, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = Boolean(search || status || from || to);

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const changeStatus = async (order: Order, next: OrderStatus) => {
    setBusyId(order.id);
    try {
      await api(`/orders/${order.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next }),
      });
      toast.push(`الطلب #${order.order_no} بقى «${STATUS_LABELS[next]}».`);
      load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نغيّر الحالة.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (order: Order) => {
    const ok = await confirm({
      title: `حذف الطلب #${order.order_no}؟`,
      message: `هيتشال طلب ${order.customer_name} نهائيًا من الحساب، ومش هينفع نرجّعه.`,
      confirmLabel: 'احذف الطلب',
      danger: true,
    });
    if (!ok) return;
    setBusyId(order.id);
    try {
      await api(`/orders/${order.id}`, { method: 'DELETE' });
      toast.push(`الطلب #${order.order_no} اتحذف.`);
      load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نحذف الطلب.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const result = await api<{ orders: any[] }>(`/orders/export/rows${queryString({ q: search, status, from, to })}`);
      if (!result.orders.length) {
        toast.push('مفيش طلبات في الفلتر الحالي نصدّرها.', 'info');
        return;
      }
      await exportOrdersToExcel(result.orders, me.shop.name);
      toast.push(`تم تنزيل ملف Excel فيه ${result.orders.length} طلب.`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'مش قادرين نصدّر الملف.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const chips = useMemo(
    () => [
      { key: '', label: 'الكل', count: data?.counts?.all ?? 0 },
      ...STATUSES.map((s) => ({ key: s, label: STATUS_LABELS[s], count: data?.counts?.[s] ?? 0 })),
    ],
    [data]
  );

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">الطلبات</h1>
          <p className="page-sub">
            {data ? `${data.total} طلب${hasFilters ? ' بالفلتر الحالي' : ''}` : 'كل طلبات المحل في مكان واحد.'}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-outline" onClick={exportExcel} disabled={exporting}>
            {exporting ? <span className="spinner" /> : <Download size={18} />}
            تصدير Excel
          </button>
          <a
            className="btn btn-primary"
            href="/app/orders/new"
            onClick={(e) => {
              e.preventDefault();
              navigate('/app/orders/new');
            }}
          >
            <Plus size={18} />
            طلب جديد
          </a>
        </div>
      </header>

      <div className="toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            className="input"
            type="search"
            placeholder="ابحث باسم العميل أو رقم الموبايل أو المنتج"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="بحث في الطلبات"
          />
          {searchInput && (
            <button type="button" className="search-clear" onClick={() => setSearchInput('')} aria-label="مسح البحث">
              <X size={16} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`btn btn-outline filter-toggle${showFilters || from || to ? ' is-active' : ''}`}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          <Filter size={17} />
          التاريخ
        </button>
      </div>

      {showFilters && (
        <div className="filter-panel fade-up">
          <div className="field">
            <label className="label" htmlFor="from">
              من تاريخ
            </label>
            <input id="from" className="input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          </div>
          <div className="field">
            <label className="label" htmlFor="to">
              لتاريخ
            </label>
            <input id="to" className="input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
          </div>
          <div className="filter-actions">
            <button type="button" className="btn btn-ghost" onClick={resetFilters}>
              مسح الفلاتر
            </button>
          </div>
        </div>
      )}

      <div className="chips" role="tablist" aria-label="فلترة بالحالة">
        {chips.map((chip) => (
          <button
            key={chip.key || 'all'}
            type="button"
            role="tab"
            aria-selected={status === chip.key}
            className={`chip${status === chip.key ? ' is-active' : ''}`}
            onClick={() => {
              setStatus(chip.key);
              setPage(1);
            }}
          >
            {chip.label}
            <span className="chip-count">{chip.count}</span>
          </button>
        ))}
      </div>

      {error && <ErrorNotice message={error} onRetry={load} />}

      {loading && !data && (
        <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 44 }} />
          ))}
        </div>
      )}

      {data && data.orders.length === 0 && (
        <div className="card">
          {hasFilters ? (
            <EmptyState
              icon={<Search size={26} />}
              title="مفيش نتائج للفلتر ده"
              description="جرّب كلمة بحث تانية، أو شيل فلتر الحالة والتاريخ وارجع للكل."
              action={
                <button type="button" className="btn btn-outline" onClick={resetFilters}>
                  مسح الفلاتر
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<Inbox size={26} />}
              title="لسه مفيش طلبات"
              description="أول ما تضيف طلب هتلاقيه هنا، وتقدر تغيّر حالته وتفتح واتساب العميل بضغطة."
              action={
                <a
                  className="btn btn-primary"
                  href="/app/orders/new"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/app/orders/new');
                  }}
                >
                  <Plus size={18} />
                  ضيف أول طلب
                </a>
              }
            />
          )}
        </div>
      )}

      {data && data.orders.length > 0 && (
        <>
          <div className="table-wrap desktop-only">
            <table className="data">
              <thead>
                <tr>
                  <th>#</th>
                  <th>العميل</th>
                  <th>المنتج</th>
                  <th>الإجمالي</th>
                  <th>الحالة</th>
                  <th>التاريخ</th>
                  <th aria-label="إجراءات" />
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => {
                  const next = NEXT_STATUS[order.status];
                  return (
                    <tr key={order.id} className={busyId === order.id ? 'is-busy' : undefined}>
                      <td className="num strong">{order.order_no}</td>
                      <td>
                        <button type="button" className="link-button" onClick={() => navigate(`/app/orders/${order.id}`)}>
                          {order.customer_name}
                        </button>
                        <div className="muted small mono" dir="ltr">
                          {order.customer_phone}
                        </div>
                      </td>
                      <td>
                        {order.product}
                        <span className="muted small"> × {order.qty}</span>
                      </td>
                      <td className="money">{formatMoney(order.total)}</td>
                      <td>
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="muted small">
                        {formatShortDate(order.created_at)}
                        <br />
                        {formatTime(order.created_at)}
                      </td>
                      <td>
                        <div className="row-actions">
                          {next && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => changeStatus(order, next)}
                              disabled={busyId === order.id}
                            >
                              {NEXT_LABEL[order.status]}
                            </button>
                          )}
                          <a
                            className="btn btn-sm btn-whatsapp btn-icon"
                            href={whatsappLink(order.customer_phone, confirmationMessage(order, me.shop.name))}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`إرسال تأكيد واتساب لـ ${order.customer_name}`}
                            title="رسالة تأكيد واتساب"
                          >
                            <WhatsAppIcon />
                          </a>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            onClick={() => navigate(`/app/orders/${order.id}`)}
                            aria-label={`تعديل طلب ${order.customer_name}`}
                            title="تعديل"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-icon"
                            onClick={() => remove(order)}
                            aria-label={`حذف طلب ${order.customer_name}`}
                            title="حذف"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="order-cards mobile-only">
            {data.orders.map((order) => {
              const next = NEXT_STATUS[order.status];
              return (
                <li key={order.id} className={`order-card${busyId === order.id ? ' is-busy' : ''}`}>
                  <div className="order-card-top">
                    <button type="button" className="link-button strong" onClick={() => navigate(`/app/orders/${order.id}`)}>
                      {order.customer_name}
                    </button>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="order-card-product">
                    {order.product} × {order.qty}
                  </p>
                  <div className="order-card-meta">
                    <span className="money">{formatMoney(order.total)}</span>
                    <span className="muted small mono" dir="ltr">
                      {order.customer_phone}
                    </span>
                    <span className="muted small">
                      {formatShortDate(order.created_at)} · {formatTime(order.created_at)}
                    </span>
                  </div>
                  <div className="order-card-actions">
                    {next && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => changeStatus(order, next)}
                        disabled={busyId === order.id}
                      >
                        {NEXT_LABEL[order.status]}
                      </button>
                    )}
                    <a
                      className="btn btn-sm btn-whatsapp"
                      href={whatsappLink(order.customer_phone, confirmationMessage(order, me.shop.name))}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <WhatsAppIcon />
                      واتساب
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost btn-icon"
                      onClick={() => navigate(`/app/orders/${order.id}`)}
                      aria-label="تعديل الطلب"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost btn-icon"
                      onClick={() => remove(order)}
                      aria-label="حذف الطلب"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {data.pages > 1 && (
            <nav className="pagination" aria-label="تنقل بين الصفحات">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronRight size={16} />
                السابق
              </button>
              <span className="muted small">
                صفحة {data.page} من {data.pages}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
                disabled={page >= data.pages}
              >
                التالي
                <ChevronLeft size={16} />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
