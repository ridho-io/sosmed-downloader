import { PlatformId } from '../types/media';

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
  hosts: string[];
  exampleUrl: string;
}

export const SUPPORTED_PLATFORMS: PlatformMeta[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'YT',
    color: '#FF0033',
    bgTint: 'rgba(255, 0, 51, 0.1)',
    hosts: ['youtube.com', 'youtu.be', 'music.youtube.com', 'm.youtube.com'],
    exampleUrl: 'https://www.youtube.com/watch?v=...',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TT',
    color: '#FE2C55',
    bgTint: 'rgba(254, 44, 85, 0.1)',
    hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    exampleUrl: 'https://www.tiktok.com/@user/video/...',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'IG',
    color: '#E1306C',
    bgTint: 'rgba(225, 48, 108, 0.1)',
    hosts: ['instagram.com', 'instagr.am'],
    exampleUrl: 'https://www.instagram.com/reel/...',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    shortLabel: 'FB',
    color: '#1877F2',
    bgTint: 'rgba(24, 119, 242, 0.1)',
    hosts: ['facebook.com', 'fb.watch', 'fb.com', 'm.facebook.com'],
    exampleUrl: 'https://www.facebook.com/watch/?v=...',
  },
  {
    id: 'x',
    label: 'X',
    shortLabel: 'X',
    color: '#1D9BF0',
    bgTint: 'rgba(29, 155, 240, 0.1)',
    hosts: ['x.com', 'twitter.com', 'mobile.twitter.com', 't.co'],
    exampleUrl: 'https://x.com/user/status/...',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    shortLabel: 'PIN',
    color: '#E60023',
    bgTint: 'rgba(230, 0, 35, 0.1)',
    hosts: ['pinterest.com', 'pin.it', 'pinterest.co.uk'],
    exampleUrl: 'https://www.pinterest.com/pin/...',
  },
  {
    id: 'reddit',
    label: 'Reddit',
    shortLabel: 'RD',
    color: '#FF4500',
    bgTint: 'rgba(255, 69, 0, 0.1)',
    hosts: ['reddit.com', 'redd.it', 'v.redd.it', 'old.reddit.com'],
    exampleUrl: 'https://www.reddit.com/r/.../comments/...',
  },
];

export function detectPlatformFromUrl(rawUrl: string): PlatformMeta | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    for (const platform of SUPPORTED_PLATFORMS) {
      if (
        platform.hosts.some(
          (host) => hostname === host || hostname.endsWith(`.${host}`)
        )
      ) {
        return platform;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getPlatformMeta(id: PlatformId): PlatformMeta {
  const found = SUPPORTED_PLATFORMS.find((p) => p.id === id);
  if (found) return found;
  return {
    id: 'other',
    label: 'Media Link',
    shortLabel: 'WEB',
    color: '#6558E8',
    bgTint: 'rgba(101, 88, 232, 0.1)',
    hosts: [],
    exampleUrl: 'https://...',
  };
}

export function validateInputUrl(rawUrl: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Please paste a media URL first.' };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Enter a valid http:// or https:// media URL.',
      };
    }
  }

  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Only http:// and https:// URLs are supported.',
      };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/.test(host)
    ) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Local or private network addresses are not allowed.',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      error: 'That does not look like a valid URL.',
    };
  }
}
