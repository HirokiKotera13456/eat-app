import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Sparkles, Loader2, Plus, CalendarDays, RefreshCw } from 'lucide-react';
import type { Meal } from '@/types';
import { RateLimitError } from '@/types';
import { postMeal, generateAiComment, getMeals, FREE_LIMIT } from '@/lib/api';
import { PhotoUploader } from '@/components/PhotoUploader';
import { ShareableCard } from '@/components/ShareableCard';
import { PersonaPicker } from '@/components/PersonaPicker';
import { StreakBanner } from '@/components/StreakBanner';
import { PlanBadge } from '@/components/PlanBadge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { APP_NAME } from '@/lib/brand';
import { DEFAULT_PERSONA_OPTION, PERSONA_OPTIONS } from '@/lib/personas';
import { computeStreak } from '@/lib/streak';

/**
 * 投稿画面（中核フロー）。
 * 写真+一言 → 投稿(postMeal) → ペルソナ選択 → AIコメント生成(generateAiComment)
 * → カード表示 → シェア。free プランの1日 FREE_LIMIT 回制限を PlanBadge とトーストで表現。
 *
 * 設計理由: バックエンドに「残り回数取得」API は無いので、getMeals が返す
 *   ai_comment_count_today で本日消費済みかを判定する。あわせて履歴から連続日数を
 *   出し、ストリークバナー(習慣化)と「自己ベスト更新」トーストに使う。
 */
export function PostPage() {
  const [file, setFile] = React.useState<File | null>(null);
  const [comment, setComment] = React.useState('');
  const [meal, setMeal] = React.useState<Meal | null>(null);
  const [meals, setMeals] = React.useState<Meal[]>([]);
  const [usedCount, setUsedCount] = React.useState(0);
  const [persona, setPersona] = React.useState(DEFAULT_PERSONA_OPTION.id);
  const [posting, setPosting] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);

  React.useEffect(() => {
    getMeals()
      .then((r) => {
        setUsedCount(r.aiCommentCountToday);
        setMeals(r.meals);
      })
      .catch(() => {
        /* 一覧取得失敗時はバッジ/ストリークをスキップ */
      });
  }, []);

  const hasAi = !!meal && meal.ai_comment.trim().length > 0;
  const exhausted = usedCount >= FREE_LIMIT;
  const personaName =
    PERSONA_OPTIONS.find((p) => p.id === persona)?.name ?? DEFAULT_PERSONA_OPTION.name;

  async function handlePost() {
    if (!file || comment.trim().length === 0) return;
    setPosting(true);
    try {
      const m = await postMeal({ userComment: comment, file });
      setMeal(m);
      // 楽観的に履歴へ加える(ストリーク即時反映)。同じ日付は置き換える。
      setMeals((prev) => {
        const before = computeStreak(prev).best;
        const next = [m, ...prev.filter((x) => x.date !== m.date)];
        const after = computeStreak(next).best;
        if (after > before) toast('🏅 自己ベスト更新！', { description: `連続記録が伸びました` });
        return next;
      });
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
      const { aiComment, aiPersona } = await generateAiComment(meal.date, persona);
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
        <h1 className="text-xl font-bold tracking-tight">{APP_NAME}</h1>
        <PlanBadge used={usedCount} />
      </div>

      {!meal ? (
        // --- 投稿フォーム ---
        <div className="space-y-4">
          <StreakBanner meals={meals} />
          <PhotoUploader value={file} onChange={setFile} />
          <Textarea
            placeholder="うちの子に一言そえて…（例: 昼寝から起きたばかりの寝ぼけ顔😪）"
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
        // --- 投稿後: カード + ペルソナ選択 + 生成 + シェア ---
        <div className="space-y-4">
          <ShareableCard meal={meal} />

          {/* ペルソナ選択(生成/再生成に反映) */}
          {!exhausted && (
            <PersonaPicker value={persona} onChange={setPersona} disabled={generating} />
          )}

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
                ? `${personaName}が考え中…`
                : hasAi
                  ? `別のコメントを生成（残り${FREE_LIMIT - usedCount}回）`
                  : `${personaName}にコメントをもらう`}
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
              <Link to="/me" className={buttonVariants({ variant: 'secondary', className: 'flex-1' })}>
                <CalendarDays className="size-4" /> マイページ
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
