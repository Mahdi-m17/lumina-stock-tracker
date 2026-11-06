type Props = {
  size?: number;
  className?: string;
};

/** Compact sun — a disc, a soft glow, and eight short rays. */
export function LuminaMark({ size = 22, className = "" }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden
    >
      <circle cx="16" cy="16" r="10" fill="currentColor" opacity="0.18" />
      <circle cx="16" cy="16" r="5.6" fill="currentColor" />
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M16 3v3.15M16 25.85V29M3 16h3.15M25.85 16H29" />
        <path d="M7.05 7.05l2.25 2.25M22.7 22.7l2.25 2.25M22.7 7.05l-2.25 2.25M7.05 22.7l2.25-2.25" />
      </g>
    </svg>
  );
}
