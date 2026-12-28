import { evalPasswordStrength } from '@kaido/shared';

export function PasswordMeter({
  password,
  phone,
  orgCode,
}: {
  password: string;
  phone?: string;
  orgCode?: string;
}) {
  const res = evalPasswordStrength(password, { phone, orgCode });
  return (
    <div className="pwd-meter">
      <div className="pwd-meter-bars" aria-label={`密码强度 ${res.score}/4`}>
        {[1, 2, 3, 4].map((seg) => (
          <i key={seg} className={res.score >= seg ? `lvl-${res.score}` : ''} />
        ))}
      </div>
      <ul className="pwd-meter-rules">
        {res.rules.map((r) => (
          <li key={r.key} className={r.ok ? 'ok' : ''}>
            {r.ok ? '✓' : '·'} {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
