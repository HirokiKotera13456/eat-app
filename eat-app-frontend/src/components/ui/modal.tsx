import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * 依存を増やさない軽量モーダル(Radix 不使用)。
 * 設計理由: 履歴のカード拡大表示だけに使うため、フォーカストラップ等は簡略化し、
 *   Esc とバックドロップクリックで閉じられれば十分とする。
 */
function Modal({ open, onClose, children, className }: ModalProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    // 背景スクロールを止める。
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in"
      onClick={onClose}
    >
      <div
        className={cn('relative w-full max-w-sm', className)}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute -right-2 -top-2 z-10 grid size-8 place-items-center rounded-full bg-background text-foreground shadow-md hover:bg-accent"
          aria-label="閉じる"
        >
          <X className="size-4" />
        </button>
        {children}
      </div>
    </div>
  );
}

export { Modal };
