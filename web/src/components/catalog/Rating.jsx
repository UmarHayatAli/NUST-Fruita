// Average rating with one decimal and the review count (F38), e.g. "★ 4.5 (12)".
import { Star } from 'lucide-react';

export function Rating({ avg, count, className = '' }) {
  if (!count) return <p className={`text-sm text-muted ${className}`}>No reviews yet</p>;
  const value = Number(avg).toFixed(1);
  return (
    <p
      role="img"
      className={`flex items-center gap-1 text-sm text-ink ${className}`}
      aria-label={`Rated ${value} out of 5 from ${count} review${count === 1 ? '' : 's'}`}
    >
      <Star className="h-4 w-4 fill-accent text-accent" aria-hidden="true" />
      <span className="font-medium">{value}</span>
      <span className="text-muted">({count})</span>
    </p>
  );
}

// Five stars for one review's rating.
export function Stars({ rating }) {
  return (
    <span role="img" className="flex" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-4 w-4 ${n <= rating ? 'fill-accent text-accent' : 'text-line'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
