import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Search, Users } from 'lucide-react';
import { api, queryString, type Customer, type Me } from '../api';
import { navigate } from '../router';
import { formatMoney, relativeDay, whatsappLink } from '@/lib/format';
import { EmptyState, ErrorNotice, Skeleton, useToast } from '../components/ui';

export default function Customers({ me }: { me: Me }) {
  const toast = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    api<{ customers: Customer[] }>(`/customers${queryString({ q: search })}`)
      .then((data) => {
        if (id === requestId.current) setCustomers(data.customers);
      })
      .catch((err) => {
        if (id === requestId.current) setError(err instanceof Error ? err.message : 'حصلت مشكلة.');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [search]);

  const openOrders = (customer: Customer) => {
    navigate(`/app/orders?q=${encodeURIComponent(customer.phone)}`);
  };

  const greet = (customer: Customer) => {
    const message = `مرحبًا ${customer.name}، بنتواصل معاك من ${me.shop.name} بخصوص طلباتك.`;
    window.open(whatsappLink(customer.phone_display || customer.phone, message), '_blank', 'noopener');
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">العملاء</h1>
          <p className="page-sub">
            كل عميل بيتجمع لوحده من الطلبات، بعدد طلباته وإجمالي مشترياته.
          </p>
        </div>
      </header>

      <div className="toolbar">
        <div className="search-box">
          <Search size={18} aria-hidden="true" />
          <input
            className="input"
            type="search"
            placeholder="ابحث باسم العميل أو رقم الموبايل"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="بحث في العملاء"
          />
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => setSearch((s) => s)} />}

      {loading && !customers && (
        <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height={40} />
          ))}
        </div>
      )}

      {customers && customers.length === 0 && (
        <div className="card">
          {search ? (
            <EmptyState
              icon={<Search size={26} />}
              title="مفيش عميل بالاسم ده"
              description="جرّب جزء من الاسم أو رقم الموبايل، أو امسح البحث وشوف كل العملاء."
              action={
                <button type="button" className="btn btn-outline" onClick={() => setSearchInput('')}>
                  مسح البحث
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<Users size={26} />}
              title="لسه مفيش عملاء"
              description="أول ما تضيف طلب باسم عميل، هيتجمع هنا لوحده مع عدد طلباته وإجمالي مشترياته."
              action={
                <a className="btn btn-primary" href="/app/orders/new" onClick={(e) => { e.preventDefault(); navigate('/app/orders/new'); }}>
                  ضيف أول طلب
                </a>
              }
            />
          )}
        </div>
      )}

      {customers && customers.length > 0 && (
        <>
          <div className="table-wrap desktop-only">
            <table className="data">
              <thead>
                <tr>
                  <th>العميل</th>
                  <th>الموبايل</th>
                  <th>عدد الطلبات</th>
                  <th>إجمالي المشتريات</th>
                  <th>آخر طلب</th>
                  <th aria-label="إجراءات" />
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.phone}>
                    <td className="strong">{customer.name}</td>
                    <td className="mono" dir="ltr">
                      {customer.phone_display || customer.phone}
                    </td>
                    <td className="num">{customer.orders_count}</td>
                    <td className="money">{formatMoney(customer.total_spent)}</td>
                    <td className="muted small">{relativeDay(customer.last_order_at)}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => openOrders(customer)}>
                          الطلبات
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-whatsapp btn-icon"
                          onClick={() => greet(customer)}
                          aria-label={`فتح واتساب ${customer.name}`}
                          title="واتساب"
                        >
                          <MessageCircle size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="order-cards mobile-only">
            {customers.map((customer) => (
              <li key={customer.phone} className="order-card">
                <div className="order-card-top">
                  <span className="strong">{customer.name}</span>
                  <span className="money">{formatMoney(customer.total_spent)}</span>
                </div>
                <div className="order-card-meta">
                  <span className="muted small mono" dir="ltr">
                    {customer.phone_display || customer.phone}
                  </span>
                  <span className="muted small">{customer.orders_count} طلب</span>
                  <span className="muted small">{relativeDay(customer.last_order_at)}</span>
                </div>
                <div className="order-card-actions">
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openOrders(customer)}>
                    الطلبات
                  </button>
                  <button type="button" className="btn btn-sm btn-whatsapp" onClick={() => greet(customer)}>
                    <MessageCircle size={16} />
                    واتساب
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
