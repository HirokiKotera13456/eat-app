import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Sparkles, Loader2, Plus, CalendarDays, RefreshCw } from 'lucide-react';
import type { Meal } from '@/types';
import { RateLimitError } from '@/types';
import { postMeal, generateAiComment, getMeals, FREE_LIMIT } from '@/lib/api';
import { PhotoUploader } from '@/components/PhotoUploader';
import { MealCard } from '@/components/MealCard';
import { PlanBadge } from '@/components/PlanBadge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/**
 * 投稿画面（中核フロー）。
 * 写真+一言 → 投稿(postMeal) → AIコメント生成(generateAiComment) → カード表示。
 * free プランの1日1回制限を PlanBadge とエラートーストで表現する。
 *
 * 設計理由: バックエンドに「残り回数取得」API は無いので、getMeals から
 *   「今日の投稿に ai_comment が付いているか」で本日消費済みかを判定する。
 */
export function PostPage() {
  const [file, setFile] = React.useState<File | null>(null);
  const [comment, setComment] = React.useState('');
  const [meal, setMeal] = React.useState<Meal | null>(null);
  const [usedCount, setUsedCount] = React.useState(0);
  const [posting, setPosting] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);

  React.useEffect(() => {
    getMeals()
      .then((r) => setUsedCount(r.aiCommentCountToday))
      .catch(() => {
        /* 一覧取得失敗時はバッジ判定をスキップ */
      });
  }, []);

  const hasAi = !!meal && meal.ai_comment.trim().length > 0;
  const exhausted = usedCount >= FREE_LIMIT;

  async function handlePost() {
    if (!file || comment.trim().length === 0) return;
    setPosting(true);
    try {
      const m = await postMeal({ userComment: comment, file });
      setMeal(m);
      toast.success('投稿しました！AIコメントを生成できます');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '投稿に失敗しました');
    } finally {
      setPosting(false);
    }
  }

  async function handleGenerate() {
    if (!meal) return;
    setGenerating(true);
    try {
      const { aiComment, aiPersona } = await generateAiComment(meal.date);
      setMeal({ ...meal, ai_comment: aiComment, ai_persona: aiPersona });
      setUsedCount((c) => c + 1);
      toast.success('AIコメントが届きました✨');
    } catch (e) {
      if (e instanceof RateLimitError) {
        setUsedCount(FREE_LIMIT);
        toast.error(e.message);
      } else {
        toast.error('AIコメントの生成に失敗しました');
      }
    } finally {
      setGenerating(false);
    }
  }

  function handleReset() {
    setMeal(null);
    setFile(null);
    setComment('');
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">今日の一皿</h1>
        <PlanBadge used={usedCount} />
      </div>

      {!meal ? (
        // --- 投稿フォーム ---
        <div className="space-y-4">
          <PhotoUploader value={file} onChange={setFile} />
          <Textarea
            placeholder="今日のごはんに一言そえて…（例: 週末の手作りパンケーキ🥞）"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={140}
            rows={3}
          />
          <Button
            size="lg"
            className="w-full"
            disabled={!file || comment.trim().length === 0 || posting}
            onClick={handlePost}
          >
            {posting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            投稿する
          </Button>
        </div>
      ) : (
        // --- 投稿後: カード + 生成 ---
        <div className="space-y-4">
          <MealCard meal={meal} />

          {/* AIコメント生成 / 再生成(1日 FREE_LIMIT 回まで) */}
          {!exhausted ? (
            <Button size="lg" className="w-full" disabled={generating} onClick={handleGenerate}>
              {generating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : hasAi ? (
                <RefreshCw className="size-4" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {generating
                ? 'やさしい美食家が考え中…'
                : hasAi
                  ? `別のコメントを生成（残り${FREE_LIMIT - usedCount}回）`
                  : 'AIコメントを生成する'}
            </Button>
          ) : (
            <p className="text-center text-sm text-muted-foreground">
              本日の無料AIコメントは使い切りました（1日{FREE_LIMIT}回）。また明日どうぞ🌙
            </p>
          )}

          {hasAi && (
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={handleReset}>
                <Plus className="size-4" /> 新しく投稿
              </Button>
              <Link to="/history" className={buttonVariants({ variant: 'secondary', className: 'flex-1' })}>
                <CalendarDays className="size-4" /> 履歴を見る
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
