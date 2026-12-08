import { useState } from 'react';

interface UserAvatarProps {
  avatarUrl?: string | null;
  fullName?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
};

export function UserAvatar({
  avatarUrl,
  fullName,
  size = 'sm',
  className = '',
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initial = (fullName?.trim().charAt(0) || 'U').toUpperCase();
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl && failedUrl !== avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={fullName || 'User profile'}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(avatarUrl)}
        className={`${sizeClass} rounded-full object-cover border border-orange-400/50 bg-zinc-200 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex items-center justify-center rounded-full bg-[#F97316] font-bold text-white uppercase shrink-0 ${className}`}
    >
      {initial}
    </div>
  );
}
