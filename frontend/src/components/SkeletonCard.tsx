import './SkeletonCard.css';

interface SkeletonCardProps {
  compact?: boolean;
}

export function SkeletonCard({ compact = false }: SkeletonCardProps) {
  return (
    <div className="card skeleton-card" aria-hidden="true">
      <div className="skeleton-card__top">
        <div className="skeleton skeleton-card__thumb" />
        <div className="skeleton-card__meta">
          <div className="skeleton skeleton-card__line skeleton-card__line--xs" />
          <div className="skeleton skeleton-card__line" />
          <div className="skeleton skeleton-card__line skeleton-card__line--short" />
        </div>
      </div>
      {!compact && (
        <div className="skeleton-card__actions">
          <div className="skeleton skeleton-card__pill" />
          <div className="skeleton skeleton-card__pill" />
        </div>
      )}
    </div>
  );
}
