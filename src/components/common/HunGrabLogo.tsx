import { Link } from 'react-router-dom';

interface HunGrabLogoProps {
  variant?: 'dark-bg' | 'light-bg';
  size?: 'sm' | 'md' | 'lg';
  to?: string;
}

export function HunGrabLogo({
  variant = 'dark-bg',
  size = 'md',
  to = '/',
}: HunGrabLogoProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group select-none">
      <div className={`${iconSize} flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path
            d="M32 10C34.4 10 36.2 11.8 36.2 14.2C36.2 14.9 36 15.5 35.7 16.1C45 17.8 52 25.9 52 35.5V39H12V35.5C12 25.9 19 17.8 28.3 16.1C28 15.5 27.8 14.9 27.8 14.2C27.8 11.8 29.6 10 32 10Z"
            fill="#FF6B00"
          />
          <rect x="8" y="42" width="48" height="6" rx="3" fill="#FF8C3B" />
          <path
            d="M21 26C21 26 24.5 22 31.5 22"
            stroke="#FFF4ED"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className={`font-display font-extrabold tracking-tight ${textSize}`}>
        <span className="text-[#FF6B00]">Hun</span>
        <span className={variant === 'dark-bg' ? 'text-white' : 'text-[#1C1917]'}>
          Grab
        </span>
      </span>
    </Link>
  );
}
