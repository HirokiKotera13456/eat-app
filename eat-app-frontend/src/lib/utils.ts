import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn/ui 標準の className 結合ヘルパ。条件付きクラス + Tailwind の重複解決。 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
