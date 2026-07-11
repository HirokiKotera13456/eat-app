import * as React from 'react';
import { ImagePlus, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 写真アップローダ。ローカル画像を選び、objectURL でプレビュー表示する。
 * 設計理由: 本物は「署名付きURLへ直接PUT」だが、モックでは選んだ File を親へ渡し、
 *   postMeal（モック）が data URL 化して保存する。ここは選択+プレビューに専念。
 */
export function PhotoUploader({
  value,
  onChange,
  className,
}: {
  value: File | null;
  onChange: (file: File | null) => void;
  className?: string;
}) {
  const [preview, setPreview] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!value) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  return (
    <label
      className={cn(
        'group relative flex aspect-[4/5] w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-input bg-muted/40 transition-colors hover:border-primary/50 hover:bg-muted/60',
        className,
      )}
    >
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
      {preview ? (
        <>
          <img src={preview} alt="プレビュー" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity group-hover:bg-black/40 group-hover:opacity-100">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-sm font-medium text-foreground">
              <RefreshCw className="size-4" /> 写真を変更
            </span>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <ImagePlus className="size-10" />
          <span className="text-sm font-medium">写真を選ぶ</span>
          <span className="text-xs">タップしてうちの子の写真をアップロード</span>
        </div>
      )}
    </label>
  );
}
