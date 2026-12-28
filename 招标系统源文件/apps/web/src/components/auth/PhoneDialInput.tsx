import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DIAL_CODES, getDialMatches, resolveDialCode } from '@kaido/shared';

const AZ_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function PhoneDialInput({
  dialCode,
  onDialChange,
  phone,
  onPhoneChange,
  onIllegalChar,
  placeholder = '请输入手机号',
}: {
  dialCode: string;
  onDialChange: (code: string) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
  onIllegalChar?: () => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(dialCode);
  const prevCodeRef = useRef(dialCode);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dialInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(dialCode);
      prevCodeRef.current = dialCode;
    }
  }, [dialCode, editing]);

  const matches = useMemo(() => getDialMatches(editing ? draft : ''), [draft, editing]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof DIAL_CODES>();
    for (const item of matches) {
      const ch = item.en[0].toUpperCase();
      const arr = map.get(ch) ?? [];
      arr.push(item);
      map.set(ch, arr);
    }
    return map;
  }, [matches]);

  const commitDraft = (raw: string) => {
    const next = resolveDialCode(raw, prevCodeRef.current);
    prevCodeRef.current = next;
    setEditing(false);
    setDraft(next);
    setOpen(false);
    onDialChange(next);
  };

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        commitDraft(draft);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open, draft]);

  const enterEditMode = () => {
    prevCodeRef.current = dialCode;
    setEditing(true);
    setDraft('+');
    setOpen(true);
    requestAnimationFrame(() => {
      const el = dialInputRef.current;
      if (el) el.setSelectionRange(1, 1);
    });
  };

  const handleDialKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (
      (e.key === 'Backspace' && (el.selectionStart ?? 0) <= 1 && (el.selectionEnd ?? 0) <= 1) ||
      (e.key === 'Delete' && (el.selectionStart ?? 0) === 0)
    ) {
      e.preventDefault();
      el.setSelectionRange(1, 1);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditing(false);
      setDraft(prevCodeRef.current);
      setOpen(false);
      el.blur();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft(draft);
      phoneInputRef.current?.focus();
    }
  };

  const handleDialInput = (raw: string) => {
    const stripped = raw.replace(/^\+*/, '');
    setDraft('+' + stripped);
    if (!open) setOpen(true);
  };

  const selectCountry = (code: string) => {
    prevCodeRef.current = code;
    setEditing(false);
    setDraft(code);
    setOpen(false);
    onDialChange(code);
    phoneInputRef.current?.focus();
  };

  const scrollToLetter = (letter: string) => {
    const target = listRef.current?.querySelector(`[data-az="${letter}"]`);
    if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="auth-input-box">
      <div className="dial-wrap" ref={wrapRef}>
        <input
          ref={dialInputRef}
          type="text"
          className="dial-input"
          aria-label="国际电话区号"
          value={editing ? draft : dialCode}
          onFocus={enterEditMode}
          onClick={() => {
            if (!editing) enterEditMode();
            else {
              const el = dialInputRef.current;
              if (el && (el.selectionStart ?? 0) < 1) el.setSelectionRange(1, 1);
            }
          }}
          onKeyDown={handleDialKeyDown}
          onChange={(e) => handleDialInput(e.target.value)}
        />
        {open && (
          <div className="dial-popup" role="listbox" aria-label="国家与地区区号选择">
            <div className="dial-list" ref={listRef}>
              {matches.length === 0 ? (
                <div className="dial-group-head">无匹配区号</div>
              ) : (
                Array.from(grouped.entries()).map(([letter, list]) => (
                  <div key={letter} data-az={letter}>
                    <div className="dial-group-head">{letter}</div>
                    {list.map((c) => (
                      <button
                        key={`${c.en}-${c.code}`}
                        type="button"
                        className={`dial-item ${c.code === dialCode ? 'active' : ''}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectCountry(c.code);
                        }}
                      >
                        <span>
                          {c.zh}
                          <span className="dial-item-en">{c.en}</span>
                        </span>
                        <span className="dial-item-code">{c.code}</span>
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>
            <div className="dial-az" aria-label="字母快速索引">
              {AZ_LETTERS.map((ch) => {
                const hasItems = grouped.has(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    className={hasItems ? '' : 'empty'}
                    disabled={!hasItems}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (hasItems) scrollToLetter(ch);
                    }}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <input
        ref={phoneInputRef}
        type="tel"
        inputMode="numeric"
        className="mono"
        placeholder={placeholder}
        value={phone}
        onChange={(e) => {
          const raw = e.target.value;
          const clean = raw.replace(/\D/g, '');
          if (clean !== raw) onIllegalChar?.();
          onPhoneChange(clean);
        }}
      />
    </div>
  );
}
