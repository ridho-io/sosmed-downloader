import { Globe } from 'lucide-react';
import { PlatformId } from '../types/media';

interface PlatformIconProps {
  platform: PlatformId;
  size?: number;
}

export function PlatformIcon({ platform, size = 18 }: PlatformIconProps) {
  switch (platform) {
    case 'youtube':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4.5" fill="#FF0033" />
          <path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="#FFFFFF" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15.6 4c.4 2.2 1.9 3.8 4 4.1v2.9a7.1 7.1 0 0 1-4-1.2v5.3a5.3 5.3 0 1 1-4.6-5.2v2.9a2.4 2.4 0 1 0 1.7 2.3V4h2.9Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5.5" stroke="#E1306C" strokeWidth="2.1" />
          <circle cx="12" cy="12" r="3.9" stroke="#E1306C" strokeWidth="2.1" />
          <circle cx="17.2" cy="6.8" r="1.25" fill="#E1306C" />
        </svg>
      );
    case 'facebook':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#1877F2" />
          <path
            d="M13.5 19v-6.1h2l.3-2.4h-2.3V9c0-.7.2-1.2 1.2-1.2h1.2V5.7c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8H9.2v2.4h1.9V19h2.4Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'x':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.5 4.5h3.8l4.1 5.6 4.8-5.6h2.2l-6 7 6.4 8.5H16l-4.5-6-5.2 6H4.1l6.4-7.4-6-8.1Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'pinterest':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#E60023" />
          <path
            d="M12.2 6.8c-3.1 0-4.9 2.1-4.9 4.3 0 1.1.6 2.3 1.5 2.7.2.1.3 0 .3-.2l.3-1c0-.1 0-.2-.1-.3-.3-.4-.5-.9-.5-1.5 0-1.6 1.2-3 3.2-3 1.7 0 2.9 1.1 2.9 2.7 0 1.8-.9 3.2-2.1 3.2-.7 0-1.2-.5-1-1.2.2-.8.6-1.7.6-2.3 0-.5-.3-1-.9-1-.7 0-1.3.7-1.3 1.7 0 .6.2 1 .2 1l-.9 3.6c-.2.9 0 2 .1 2.1.1.1.2 0 .2-.1.1-.1 1-1.3 1.3-2.4l.4-1.5c.4.7 1.3 1.2 2.2 1.2 2.9 0 4.8-2.6 4.8-5.8 0-2.9-2.5-5.3-5.9-5.3Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'reddit':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#FF4500" />
          <path
            d="M16.8 12.1a1.3 1.3 0 0 0-2.2-.9 6.2 6.2 0 0 0-3.2-1l.6-2.7 1.9.4a1 1 0 1 0 .2-.8l-2.3-.5a.4.4 0 0 0-.5.3l-.7 3.3a6.2 6.2 0 0 0-3.3 1 1.3 1.3 0 1 0-1.4 2.1 2.3 2.3 0 0 0 0 .5c0 2.2 2.6 4 5.9 4s5.9-1.8 5.9-4a2.3 2.3 0 0 0 0-.5c.5-.2.8-.6.8-1.2ZM9.4 13.3a.9.9 0 1 1 1.8 0 .9.9 0 0 1-1.8 0Zm4.8 2.4c-.6.6-1.6.7-2.2.7s-1.6-.1-2.2-.7a.3.3 0 0 1 .4-.4c.4.4 1.2.5 1.8.5s1.4-.1 1.8-.5a.3.3 0 0 1 .4.4Zm-.1-1.5a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    default:
      return <Globe size={size} />;
  }
}
