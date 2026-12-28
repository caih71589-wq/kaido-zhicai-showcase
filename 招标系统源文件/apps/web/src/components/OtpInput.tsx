import React, { useRef } from 'react';

export function OtpInput({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (val: string) => void;
  error?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  const handleInput = (idx: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      const next = [...chars];
      next[idx] = '';
      onChange(next.join(''));
      return;
    }
    const next = [...chars];
    for (let k = 0; k < digits.length && idx + k < 6; k++) {
      next[idx + k] = digits[k];
    }
    const joined = next.join('');
    onChange(joined);
    const focusIdx = Math.min(5, idx + digits.length);
    refs.current[focusIdx]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !chars[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
  };

  return (
    <div className={`otp-grid ${error ? 'shake' : ''}`}>
      {chars.map((ch, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          className="otp-cell"
          inputMode="numeric"
          maxLength={6}
          value={ch}
          aria-label={`验证码第 ${idx + 1} 位`}
          onChange={(e) => handleInput(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
        />
      ))}
    </div>
  );
}
