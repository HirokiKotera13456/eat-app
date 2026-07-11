import * as React from 'react';
import { cn } from '@/lib/utils';
import { APP_EMOJI } from '@/lib/brand';

/**
 * ペット写真の表示。設計理由: 写真URLが読み込めない環境でも崩れないよう、
 * 読み込み失敗時は温かいグラデーション + 絵文字にフォールバックする。
 *
 * crossOrigin="anonymous": 共有カードの PNG 化(html-to-image)で、別オリジンの
 *   署名付き S3 画像を canvas に取り込めるようにするため。S3 バケットは GET を
 *   CORS 許可済み。これが無いと canvas が tainted になり PNG 化に失敗する。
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
          'grid place-items-center bg-gradient-to-br from-amber-200 via-amber-400 to-orange-300 text-5xl',
          className,
        )}
        aria-label={alt}
        role="img"
      >
        {APP_EMOJI}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      crossOrigin="anonymous"
      onError={() => setError(true)}
      className={cn('object-cover', className)}
    />
  );
}
