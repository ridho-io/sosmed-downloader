import { PlatformId } from '../types/media';
import { getPlatformMeta } from '../utils/platforms';
import { PlatformIcon } from './PlatformIcon';
import './PlatformBadge.css';

interface PlatformBadgeProps {
  platform: PlatformId;
  customLabel?: string;
  inline?: boolean;
}

export function PlatformBadge({
  platform,
  customLabel,
  inline = false,
}: PlatformBadgeProps) {
  const meta = getPlatformMeta(platform);
  return (
    <span
      className={`platform-badge ${inline ? 'platform-badge--inline' : ''}`}
      style={
        inline
          ? undefined
          : {
              backgroundColor: meta.bgTint,
              color: meta.color,
            }
      }
    >
      <PlatformIcon platform={platform} size={inline ? 14 : 15} />
      <span>{customLabel || meta.label}</span>
    </span>
  );
}
