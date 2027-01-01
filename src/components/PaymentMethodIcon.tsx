import type { ReactNode } from 'react';
import { UpiPaymentMethod } from '../types/game';

interface SizeProps {
  size?: 'sm' | 'md';
}

export function GPayLogo({ size = 'md' }: SizeProps = {}) {
  const box = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-10 h-10 rounded-xl';
  const icon = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div
      className={`${box} bg-white ring-1 ring-slate-200 flex items-center justify-center shrink-0 shadow-xs`}
    >
      <svg viewBox="0 0 24 24" className={icon} aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.58-5.15 3.58-8.83z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4-3.1z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.1C6.22 6.86 8.87 4.75 12 4.75z"
        />
      </svg>
    </div>
  );
}

export function PhonePeLogo({ size = 'md' }: SizeProps = {}) {
  const box = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-10 h-10 rounded-xl';
  const icon = size === 'sm' ? 'w-4 h-4' : 'w-6 h-6';
  return (
    <div
      className={`${box} bg-[#5F259F] flex items-center justify-center shrink-0 shadow-xs`}
    >
      <svg viewBox="0 0 32 32" className={icon} aria-hidden="true">
        <path
          fill="#FFFFFF"
          d="M21.9 10.9h-2.7l-4.1-4.8a.9.9 0 0 0-1.2-.1l-1.3.9c-.2.2-.3.5-.1.7l2.9 3.3H9.3c-.5 0-.8.4-.8.9v1.5c0 .5.4.8.8.8h1.5v5.6c0 2.9 1.6 4.7 4.2 4.7 1.1 0 2-.3 2.7-.7v2.4c0 .5.4.9.9.9h1.6c.5 0 .9-.4.9-.9V14.1h.8c.5 0 .9-.4.9-.8v-1.5c0-.5-.4-.9-.9-.9zm-4.2 9.9c-.6.4-1.3.6-2.1.6-1.2 0-1.9-.7-1.9-2.1v-5.2h4v6.7z"
        />
      </svg>
    </div>
  );
}

export function PaytmLogo({ size = 'md' }: SizeProps = {}) {
  const box = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-10 h-10 rounded-xl';
  const icon = size === 'sm' ? 'w-6 h-3' : 'w-8 h-4';
  return (
    <div
      className={`${box} bg-white ring-1 ring-slate-200 flex items-center justify-center shrink-0 shadow-xs`}
    >
      <svg viewBox="0 0 40 20" className={icon} aria-hidden="true">
        <text
          x="1"
          y="15"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="13.5"
          fill="#002970"
        >
          Pay
        </text>
        <text
          x="23.5"
          y="15"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="13.5"
          fill="#00BAF2"
        >
          tm
        </text>
      </svg>
    </div>
  );
}

export function FamAppLogo({ size = 'md' }: SizeProps = {}) {
  const box = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-10 h-10 rounded-xl';
  const icon = size === 'sm' ? 'w-3.5 h-3.5' : 'w-5 h-5';
  return (
    <div
      className={`${box} bg-gradient-to-br from-[#FFCC00] to-[#F59E0B] flex items-center justify-center shrink-0 shadow-xs`}
    >
      <svg viewBox="0 0 24 24" className={icon} aria-hidden="true">
        <path fill="#0F172A" d="M7 4h11v3.2h-7.2v3.3h6.1v3.2h-6.1V20H7V4z" />
      </svg>
    </div>
  );
}

export function UpiLogo({ size = 'md' }: SizeProps = {}) {
  const box = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-10 h-10 rounded-xl';
  const icon = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div
      className={`${box} bg-slate-100 ring-1 ring-slate-200 flex items-center justify-center shrink-0`}
    >
      <svg viewBox="0 0 24 24" className={icon} aria-hidden="true">
        <path fill="#097939" d="M13 3l7 9-7 9h-3l7-9-7-9h3z" />
        <path fill="#ED752E" d="M8 3l7 9-7 9H5l7-9-7-9h3z" />
      </svg>
    </div>
  );
}

export function getPaymentMethodInfo(method?: string): {
  label: string;
  renderIcon: (size?: 'sm' | 'md') => ReactNode;
} {
  switch (method as UpiPaymentMethod | undefined) {
    case 'gpay':
      return {
        label: 'Google Pay',
        renderIcon: (size = 'sm') => <GPayLogo size={size} />,
      };
    case 'phonepe':
      return {
        label: 'PhonePe',
        renderIcon: (size = 'sm') => <PhonePeLogo size={size} />,
      };
    case 'paytm':
      return {
        label: 'Paytm',
        renderIcon: (size = 'sm') => <PaytmLogo size={size} />,
      };
    case 'fampay':
      return {
        label: 'FamApp',
        renderIcon: (size = 'sm') => <FamAppLogo size={size} />,
      };
    case 'upi':
    default:
      return {
        label: 'UPI / QR',
        renderIcon: (size = 'sm') => <UpiLogo size={size} />,
      };
  }
}

export function PaymentMethodTag({
  method,
  showLabel = true,
}: {
  method?: string;
  showLabel?: boolean;
}) {
  const info = getPaymentMethodInfo(method);
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      {info.renderIcon('sm')}
      {showLabel && (
        <span className="text-[11px] font-extrabold text-slate-700 whitespace-nowrap">
          {info.label}
        </span>
      )}
    </span>
  );
}
