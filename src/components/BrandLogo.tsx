export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="2" fill="#F2EEE4" />
      <path d="M6 6H50L58 14V58H6V6Z" stroke="#15120F" strokeWidth="3" />
      <path d="M50 6V14H58" stroke="#15120F" strokeWidth="2.5" />
      <rect x="16" y="16" width="6" height="32" fill="#15120F" />
      <path d="M26 32L42 16H48L33 31L48 48H41L26 32Z" fill="#C8321C" />
      <rect x="20" y="29" width="6" height="6" transform="rotate(45 23 32)" fill="#C8321C" />
    </svg>
  );
}
