export function PixoraLogo({
  size = 'md',
  showWordmark = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}) {
  const iconDim = size === 'lg' ? 40 : size === 'sm' ? 24 : 30;
  const textSize =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="pixoraMark" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="#0B0E17" />
        <rect x="2" y="2" width="60" height="60" rx="14" stroke="url(#pixoraMark)" strokeOpacity="0.45" strokeWidth="2.5" />
        <path d="M18 17H36C43.1797 17 49 22.8203 49 30C49 37.1797 43.1797 43 36 43H26V50H18V17Z" fill="url(#pixoraMark)" />
        <path d="M26 24.5V35.5H35.5C38.5376 35.5 41 33.0376 41 30C41 26.9624 38.5376 24.5 35.5 24.5H26Z" fill="#0B0E17" />
        <path d="M32.5 27L38 30L32.5 33V27Z" fill="#38BDF8" />
      </svg>
      {showWordmark && (
        <span className={`font-display font-bold tracking-tight text-white ${textSize}`}>
          PIXORA AI
        </span>
      )}
    </span>
  );
}
