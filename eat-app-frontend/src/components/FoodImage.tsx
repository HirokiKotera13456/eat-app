import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * 写真表示。設計理由: seed の外部写真URLが読み込めない環境でも崩れないよう、
 * 読み込み失敗時は温かいグラデーション + 絵文字にフォールバックする。
 */
export function FoodImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [error, setError] = React.useState(false);

  if (error || !src) {
    return (
      <div
        className={cn(
          'grid place-items-center bg-gradient-to-br from-amber-200 via-orange-300 to-rose-300 text-5xl',
          className,
        )}
        aria-label={alt}
        role="img"
      >
        🍽️
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setError(true)}
      className={cn('object-cover', className)}
    />
  );
}
