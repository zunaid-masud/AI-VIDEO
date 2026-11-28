import { Film } from 'lucide-react';
import { useState } from 'react';

export function ImageWithFallback({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] via-[#13182B] to-[#090B14] text-slate-400 p-6 ${className}`}
      >
        <Film className="h-8 w-8 text-sky-400/70 mb-2" />
        <span className="text-xs text-center text-slate-400">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
