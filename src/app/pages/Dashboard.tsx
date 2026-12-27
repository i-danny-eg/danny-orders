import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  PackagePlus,
  Plus,
  ShoppingBag,
  TrendingUp,
  XCircle,
  CircleDollarSign,
} from 'lucide-react';
import { api, type Me, type Stats } from '../api';
import { navigate } from '../router';
import { formatMoney, relativeDay, whatsappLink, confirmationMessage } from '@/lib/format';
import { CardsSkeleton, EmptyState, ErrorNotice, Skeleton, StatusBadge } from '../components/ui';

const weekday = new Intl.DateTimeFormat('ar-EG', { weekday: 'short', timeZone: 'Africa/Cairo' });

function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  tone?: 'default' | 'accent' | 'warn' | 'danger';
}) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export default function Dashboard({ me }: { me: Me }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api<Stats>('/stats')
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : 'حصلت مشكلة.'));
  };

  useEffect(() => {
    load();
  }, []);

  const greeting = (() => {
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date())
    );
    if (hour < 12) return 'صباح الخير';
    if (hour < 17) return 'نهارك سعيد';
    return 'مساء الخير';
  })();

  const maxSales = Math.max(1, ...(stats?.series ?? []).map((d) => d.sales));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="page-eyebrow">{greeting}</p>
          <h1 className="page-title">{me.shop.name}</h1>
          <p className="page-sub">
            ده ملخص شغل المحل. أول ما ييجي طلب جديد هتلاقيه هنا وفي صفحة الطلبات.
          </p>
        </div>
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
      </header>

      {error && <ErrorNotice message={error} onRetry={load} />}
      {!stats && !error && <CardsSkeleton count={4} />}

      {stats && (
        <>
          <section className="stat-grid" aria-label="ملخص الأرقام">
            <StatCard
              label="طلبات النهاردة"
              value={String(stats.today.orders)}
              hint={stats.today.orders === 1 ? 'طلب واحد' : `${stats.today.orders} طلبات`}
              icon={<ShoppingBag size={18} />}
              tone="accent"
            />
            <StatCard
              label="مبيعات النهاردة"
              value={formatMoney(stats.today.sales)}
              hint="من غير الطلبات الملغية"
              icon={<CircleDollarSign size={18} />}
            />
            <StatCard
              label="مبيعات الشهر"
              value={formatMoney(stats.month.sales)}
              hint={stats.month.orders === 1 ? 'طلب واحد الشهر ده' : `${stats.month.orders} طلبات الشهر ده`}
              icon={<TrendingUp size={18} />}
            />
            <StatCard
              label="محتاج تأكيد"
              value={String(stats.pending)}
              hint={stats.pending > 0 ? 'طلبات لسه جديدة' : 'كل الطلبات اتأكدت'}
              icon={<ClipboardList size={18} />}
              tone={stats.pending > 0 ? 'warn' : 'default'}
            />
            <StatCard
              label="طلبات ملغية"
              value={String(stats.cancelled)}
              hint="إجمالي من الأول"
              icon={<XCircle size={18} />}
              tone={stats.cancelled > 0 ? 'danger' : 'default'}
            />
          </section>

          <div className="dash-grid">
            <section className="card card-pad" aria-label="مبيعات آخر ٧ أيام">
              <div className="card-head">
                <h2>آخر ٧ أيام</h2>
                <span className="muted small">المبيعات اليومية</span>
              </div>

              {stats.series.every((d) => d.sales === 0) ? (
                <div className="chart-empty">
                  <div className="empty-state" style={{ padding: '24px 8px' }}>
                    <div className="empty-icon">
                      <TrendingUp size={24} />
                    </div>
                    <h3>أول أسبوع لسه فاضي</h3>
                    <p>أول ما تسجّل طلب، مبيعاته هتظهر هنا يوم بيوم.</p>
                  </div>
                </div>
              ) : (
                <div className="chart" role="img" aria-label="مخطط مبيعات آخر سبعة أيام">
                  {stats.series.map((day) => {
                    const height = Math.max(4, Math.round((day.sales / maxSales) * 100));
                    return (
                      <div className="chart-col" key={day.date}>
                        <span className="chart-value">{day.sales > 0 ? formatMoney(day.sales) : ''}</span>
                        <div className="chart-bar-track">
                          <div
                            className={`chart-bar${day.sales > 0 ? '' : ' is-empty'}`}
                            style={{ height: day.sales > 0 ? `${height}%` : '6px' }}
                          />
                        </div>
                        <span className="chart-label">{weekday.format(new Date(`${day.date}T12:00:00Z`))}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card card-pad" aria-label="آخر الطلبات">
              <div className="card-head">
                <h2>آخر الطلبات</h2>
                <a
                  className="link-inline"
                  href="/app/orders"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/app/orders');
                  }}
                >
                  كل الطلبات
                  <ArrowLeft size={14} />
                </a>
              </div>

              {stats.recent.length === 0 ? (
                <EmptyState
                  icon={<PackagePlus size={28} />}
                  title="أول طلب لسه مستني"
                  description="ضيف أول طلب يدويًا وهتلاقي كل حاجة بتتحسب لوحدها: الإجمالي، مبيعات اليوم، وملخص الشهر."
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
              ) : (
                <ul className="recent-list">
                  {stats.recent.map((order) => (
                    <li key={order.id} className="recent-item">
                      <button
                        type="button"
                        className="recent-main"
                        onClick={() => navigate(`/app/orders/${order.id}`)}
                      >
                        <span className="recent-name">
                          {order.customer_name}
                          <span className="muted small">#{order.order_no}</span>
                        </span>
                        <span className="muted small">
                          {order.product} × {order.qty} · {relativeDay(order.created_at)}
                        </span>
                      </button>
                      <span className="recent-side">
                        <span className="money">{formatMoney(order.total)}</span>
                        <StatusBadge status={order.status} />
                      </span>
                      <a
                        className="btn btn-sm btn-ghost btn-icon"
                        href={whatsappLink(order.customer_phone, confirmationMessage(order, me.shop.name))}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`فتح واتساب ${order.customer_name}`}
                        title="واتساب"
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                          <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.9-4.44 9.9-9.9S17.5 2 12.04 2Zm0 18.02c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.05-.2-.31a8.13 8.13 0 0 1-1.25-4.35c0-4.49 3.65-8.14 8.14-8.14s8.14 3.65 8.14 8.14-3.65 8.22-8.04 8.22Zm4.47-6.1c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.55.12-.16.24-.63.79-.77.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.32-.75-1.8-.2-.47-.4-.41-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
                        </svg>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {!stats && error && (
        <div className="card card-pad">
          <Skeleton height={120} />
        </div>
      )}
    </div>
  );
}
