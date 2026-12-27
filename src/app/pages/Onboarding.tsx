import { useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageCircle, PackagePlus, Settings2 } from 'lucide-react';
import type { Me } from '../api';
import { navigate } from '../router';

const STEPS = [
  {
    icon: Settings2,
    title: 'ظبّط بيانات محلك',
    text: 'اسم المحل ورقمه ومصاريف الشحن الافتراضية. الاسم ده اللي بيظهر في رسالة التأكيد للعميل.',
    cta: 'افتح الإعدادات',
    href: '/app/settings',
  },
  {
    icon: PackagePlus,
    title: 'ضيف أول طلب',
    text: 'اسم العميل، رقمه، المنتج، الكمية، السعر، والشحن. الإجمالي بيتحسب لوحده من غير آلة حاسبة.',
    cta: 'ضيف طلب',
    href: '/app/orders/new',
  },
  {
    icon: MessageCircle,
    title: 'ابعت التأكيد على واتساب',
    text: 'جنب كل طلب زرار واتساب بيفتح شات العميل برسالة تأكيد جاهزة فيها تفاصيل الطلب والإجمالي.',
    cta: 'شوف الطلبات',
    href: '/app/orders',
  },
];

export default function Onboarding({ me, onDone }: { me: Me; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  const go = (href: string) => {
    onDone();
    navigate(href);
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal modal-md onboarding" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
        <div className="onboarding-progress" aria-hidden="true">
          {STEPS.map((_, index) => (
            <span key={index} className={`onboarding-dot${index <= step ? ' is-done' : ''}`} />
          ))}
        </div>

        <div className="onboarding-body">
          <div className="onboarding-icon">
            <Icon size={26} />
          </div>
          <p className="page-eyebrow">خطوة {step + 1} من {STEPS.length}</p>
          <h2 id="onboarding-title">{current.title}</h2>
          <p className="onboarding-text">{current.text}</p>
        </div>

        <div className="onboarding-actions">
          <button type="button" className="btn btn-ghost" onClick={onDone}>
            {isLast ? 'ابدأ الشغل' : 'تخطي الشرح'}
          </button>
          <div className="onboarding-next">
            {step > 0 && (
              <button type="button" className="btn btn-outline" onClick={() => setStep((s) => s - 1)}>
                رجوع
              </button>
            )}
            {isLast ? (
              <button type="button" className="btn btn-primary" onClick={onDone}>
                <CheckCircle2 size={18} />
                تمام، فهمت
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>
                التالي
                <ArrowLeft size={18} />
              </button>
            )}
          </div>
        </div>

        <button type="button" className="onboarding-try" onClick={() => go(current.href)}>
          {current.cta}
          <ArrowLeft size={14} />
        </button>
      </div>
    </div>
  );
}
