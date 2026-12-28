import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export function Seal({
  children,
  variant = 'default',
  className = '',
}: {
  children?: React.ReactNode;
  variant?: 'default' | 'quiet' | 'ok' | 'warn' | 'ai';
  className?: string;
}) {
  const variantClass =
    variant === 'quiet'
      ? 'quiet'
      : variant === 'ok'
        ? 'ok'
        : variant === 'warn'
          ? 'warn'
          : variant === 'ai'
            ? 'ai-tag'
            : '';
  return <span className={`seal ${variantClass} ${className}`.trim()}>{children}</span>;
}

export function Dot({
  status,
  children,
}: {
  status: 'ok' | 'warn' | 'danger' | 'ai';
  children: React.ReactNode;
}) {
  return <span className={`dot ${status}`}>{children}</span>;
}

export function Drawer({
  open,
  eyebrow,
  title,
  onClose,
  children,
}: {
  open: boolean;
  eyebrow?: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            borderBottom: '1px solid var(--line-strong)',
            paddingBottom: 'var(--s3)',
          }}
        >
          <span className="eyebrow">{eyebrow || 'Detail'}</span>
          <button className="btn" onClick={onClose} style={{ padding: '8px 14px' }}>
            关闭
          </button>
        </div>
        <h2 style={{ font: '700 var(--t-xl)/1.3 var(--f-display)', margin: 'var(--s4) 0 var(--s2)' }}>
          {title}
        </h2>
        {children}
      </aside>
    </>,
    document.body
  );
}
