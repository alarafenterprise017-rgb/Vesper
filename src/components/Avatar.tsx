import { useState } from 'react';
import type { PresenceStatus } from '../types/messaging';

interface AvatarProps {
  name: string;
  src?: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  presence?: PresenceStatus;
  shape?: 'circle' | 'rounded' | 'square';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-20 w-20 text-2xl',
};

const DOT_SIZES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border -right-0.5 -bottom-0.5',
  sm: 'h-2.5 w-2.5 border-[1.5px] -right-0.5 -bottom-0.5',
  md: 'h-3 w-3 border-2 -right-0.5 -bottom-0.5',
  lg: 'h-3.5 w-3.5 border-2 right-0 bottom-0',
  xl: 'h-4 w-4 border-2 right-1 bottom-1',
};

export const PRESENCE_LABELS: Record<PresenceStatus, string> = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do not disturb',
  offline: 'Offline',
};

const PRESENCE_COLORS: Record<PresenceStatus, string> = {
  online: 'bg-emerald-500',
  idle: 'bg-amber-500',
  dnd: 'bg-rose-500',
  offline: 'bg-slate-400 dark:bg-slate-500',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Avatar({
  name,
  src,
  color = '#5b6df6',
  size = 'md',
  presence,
  shape = 'circle',
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(src) && !imgFailed;
  const radiusClass =
    shape === 'circle' ? 'rounded-full' : shape === 'square' ? 'rounded-none' : 'rounded-xl';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${SIZE_CLASSES[size]} ${radiusClass} flex items-center justify-center overflow-hidden font-display font-semibold text-white select-none`}
        style={{ backgroundColor: color }}
      >
        {showImage ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {presence && (
        <span
          title={PRESENCE_LABELS[presence]}
          aria-label={PRESENCE_LABELS[presence]}
          className={`absolute ${DOT_SIZES[size]} ${PRESENCE_COLORS[presence]} rounded-full border-white dark:border-[#171920]`}
        />
      )}
    </div>
  );
}
