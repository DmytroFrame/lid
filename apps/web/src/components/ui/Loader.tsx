import { useT } from '@/i18n';

/** Centred spinner for screens that wait for data. */
export function Loader({ label = true }: { label?: boolean }) {
  const t = useT();
  return (
    <div className="loader" role="status" aria-live="polite">
      <span className="spinner" />
      {label && <span className="muted small">{t.loading}</span>}
    </div>
  );
}

/** Placeholder rows with a shimmer, shaped like the content that is loading. */
export function SkeletonRows({ count = 6, avatar = true }: { count?: number; avatar?: boolean }) {
  return (
    <div className="skeleton-list" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-row">
          {avatar && <span className="skeleton circle" />}
          <span className="skeleton-lines">
            <span className="skeleton line" style={{ width: `${60 + ((i * 17) % 30)}%` }} />
            <span className="skeleton line short" />
          </span>
        </div>
      ))}
    </div>
  );
}
