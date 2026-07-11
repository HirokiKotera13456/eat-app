import * as React from 'react';
import { toBlob } from 'html-to-image';
import { toast } from 'sonner';
import { Share2, Loader2 } from 'lucide-react';
import type { Meal } from '@/types';
import { Button } from '@/components/ui/button';
import { APP_NAME, APP_URL } from '@/lib/brand';

/**
 * ワンタップ共有ボタン(拡散の核)。
 * 設計理由: 投稿カードの DOM を PNG 化し、Web Share API でストーリーズ/X/LINE 等へ
 *   ワンタップ共有する。画像に URL の透かしが入っているので流入導線になる。
 *   Web Share(ファイル共有)非対応の PC では、PNG ダウンロード + リンクコピーに
 *   フォールバックする。
 *
 * CORS 注意: カード内のペット写真は署名付き S3 URL(別オリジン)。FoodImage に
 *   crossOrigin="anonymous" を付け、S3 は GET を CORS 許可済みなので canvas 化できる。
 *   取り込みに失敗しても、html-to-image は描画を止めないため文字/背景だけの
 *   カードとして共有は続行できる。
 */
export function ShareButton({
  targetRef,
  meal,
  className,
}: {
  targetRef: React.RefObject<HTMLElement | null>;
  meal: Meal;
  className?: string;
}) {
  const [busy, setBusy] = React.useState(false);

  const shareText = buildShareText(meal);

  async function handleShare() {
    const node = targetRef.current;
    if (!node) return;
    setBusy(true);
    try {
      // skipFonts: Google Fonts(別オリジン)の埋め込みで失敗しないように。
      //   フォントは端末のフォールバックで描画される。cacheBust は使わない
      //   (署名付き S3 URL にクエリを足すと署名不一致で 403 になるため)。
      const blob = await toBlob(node, { pixelRatio: 2, skipFonts: true });
      if (!blob) throw new Error('画像の生成に失敗しました');

      const file = new File([blob], `${APP_NAME}-${meal.date}.png`, { type: 'image/png' });

      // 1) ファイル共有(モバイルのネイティブ共有シート)。
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: shareText, url: APP_URL });
        return;
      }

      // 2) フォールバック: PNG ダウンロード + リンクコピー(主に PC)。
      downloadBlob(blob, file.name);
      await copyLink();
      toast.success('画像を保存し、リンクをコピーしました');
    } catch (err) {
      // ユーザーが共有シートをキャンセルした場合は AbortError。無視する。
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.error('share failed', err);
      toast.error('共有に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" className={className} disabled={busy} onClick={handleShare}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Share2 className="size-4" />}
      シェアする
    </Button>
  );
}

/** 共有テキスト。AI に言われた一言を引用して興味を引く。 */
function buildShareText(meal: Meal): string {
  const persona = meal.ai_persona || 'AI';
  if (meal.ai_comment.trim()) {
    return `${persona}にこう言われた✨\n「${meal.ai_comment}」\n#${APP_NAME}`;
  }
  return `${APP_NAME} でうちの子を記録中🐶`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(APP_URL);
  } catch {
    /* クリップボード非対応環境では黙ってスキップ(画像は保存済み)。 */
  }
}
