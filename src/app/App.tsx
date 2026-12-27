import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Users,
} from 'lucide-react';
import { api, ApiRequestError, type Me } from './api';
import { navigate, usePathname } from './router';
import { getTheme, toggleTheme } from './theme';
import { ConfirmProvider, Logo, ToastProvider, useToast } from './components/ui';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import OrderForm from './pages/OrderForm';
import Customers from './pages/Customers';
import Settings from './pages/Settings';
import Onboarding from './pages/Onboarding';
import { Skeleton } from './components/ui';

const NAV = [
  { key: '', label: 'الرئيسية', href: '/app', icon: LayoutDashboard },
  { key: 'orders', label: 'الطلبات', href: '/app/orders', icon: ClipboardList },
  { key: 'customers', label: 'العملاء', href: '/app/customers', icon: Users },
  { key: 'settings', label: 'الإعدادات', href: '/app/settings', icon: SettingsIcon },
];

function Shell({ me, onMeChange }: { me: Me; onMeChange: (me: Me) => void }) {
  const pathname = usePathname();
  const toast = useToast();
  const [theme, setThemeState] = useState(getTheme);
  const [showOnboarding, setShowOnboarding] = useState(me.shop.onboarded === 0);

  const segments = pathname.replace(/^\/app\/?/, '').split('/').filter(Boolean);
  const section = segments[0] ?? '';
  const activeKey = section === 'orders' ? 'orders' : section;

  const onToggleTheme = () => {
    const next = toggleTheme();
    setThemeState(next);
  };

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    } catch {
      toast.push('مش قادرين نسجل الخروج دلوقتي. جرّب تاني.', 'error');
    }
  };

  const finishOnboarding = async () => {
    setShowOnboarding(false);
    onMeChange({ ...me, shop: { ...me.shop, onboarded: 1 } });
    try {
      await api('/shop/onboarded', { method: 'POST' });
    } catch {
      /* non-blocking */
    }
  };

  let page: React.ReactNode;
  if (section === '') page = <Dashboard me={me} />;
  else if (section === 'orders' && segments.length === 1) page = <Orders me={me} />;
  else if (section === 'orders' && segments[1] === 'new') page = <OrderForm me={me} />;
  else if (section === 'orders' && segments[1]) page = <OrderForm me={me} orderId={segments[1]} />;
  else if (section === 'customers') page = <Customers me={me} />;
  else if (section === 'settings') page = <Settings me={me} onMeChange={onMeChange} />;
  else page = <Dashboard me={me} />;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="التنقل الرئيسي">
        <a className="sidebar-brand" href="/app">
          <Logo size={32} />
        </a>

        <nav className="sidebar-nav">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = activeKey === item.key;
            return (
              <a
                key={item.key}
                href={item.href}
                className={`nav-item${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.href);
                }}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        <a
          className="btn btn-primary sidebar-cta"
          href="/app/orders/new"
          onClick={(e) => {
            e.preventDefault();
            navigate('/app/orders/new');
          }}
        >
          <Plus size={18} />
          طلب جديد
        </a>

        <div className="sidebar-foot">
          <div className="shop-chip">
            <span className="shop-avatar">{me.shop.name.trim().charAt(0)}</span>
            <span className="shop-meta">
              <strong>{me.shop.name}</strong>
              <span className="muted">{me.user.email}</span>
            </span>
          </div>
          <div className="sidebar-actions">
            <button type="button" className="btn btn-ghost btn-icon" onClick={onToggleTheme} aria-label="تبديل الوضع الليلي">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={logout} aria-label="تسجيل الخروج">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <header className="topbar">
        <a className="topbar-brand" href="/app" onClick={(e) => { e.preventDefault(); navigate('/app'); }}>
          <Logo size={26} />
        </a>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost btn-icon" onClick={onToggleTheme} aria-label="تبديل الوضع الليلي">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={logout} aria-label="تسجيل الخروج">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="app-main" id="main">
        <div className="app-content">{page}</div>
      </main>

      <nav className="bottom-nav" aria-label="التنقل">
        {NAV.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = activeKey === item.key;
          return (
            <a
              key={item.key}
              href={item.href}
              className={`bottom-item${active ? ' is-active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.href);
              }}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </a>
          );
        })}

        <a
          href="/app/orders/new"
          className="bottom-add"
          aria-label="طلب جديد"
          onClick={(e) => {
            e.preventDefault();
            navigate('/app/orders/new');
          }}
        >
          <Plus size={24} />
        </a>

        {NAV.slice(2).map((item) => {
          const Icon = item.icon;
          const active = activeKey === item.key;
          return (
            <a
              key={item.key}
              href={item.href}
              className={`bottom-item${active ? ' is-active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.href);
              }}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </a>
          );
        })}
      </nav>

      {showOnboarding && <Onboarding me={me} onDone={finishOnboarding} />}
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api<Me>('/me');
      setMe(data);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace(`/login?next=${next}`);
        return;
      }
      setError(err instanceof Error ? err.message : 'حصلت مشكلة في تحميل بيانات الحساب.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="app-boot">
        <div className="card card-pad" style={{ maxWidth: 420, textAlign: 'center' }}>
          <h2 style={{ marginBottom: 8 }}>مش قادرين نحمّل حسابك</h2>
          <p className="muted" style={{ marginBottom: 16 }}>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            جرّب تاني
          </button>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="app-boot">
        <div style={{ width: '100%', maxWidth: 420, display: 'grid', gap: 12 }}>
          <Skeleton height={28} width="45%" />
          <Skeleton height={110} />
          <Skeleton height={110} />
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <ConfirmProvider>
        <Shell me={me} onMeChange={setMe} />
      </ConfirmProvider>
    </ToastProvider>
  );
}
