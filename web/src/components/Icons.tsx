const common = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export function BackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" strokeWidth="2" {...common}>
      <path d="M10 3 5 8l5 5" />
    </svg>
  );
}

export function ExternalIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" strokeWidth="1.8" {...common}>
      <path d="M9 2h5v5M14 2 7 9M12 10v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" strokeWidth="1.8" {...common}>
      <path d="M2 2l8 8M10 2l-8 8" />
    </svg>
  );
}
