import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// 設計理由: Tailwind v4 は専用 Vite プラグインで動く(PostCSS 設定ファイル不要)。
//   `@` を src に割り当て、shadcn/ui 流の import (@/components/...) を使えるようにする。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // 設計理由: amazon-cognito-identity-js が内部で使う buffer ポリフィルが
  //   Node の `global` を参照するが、ブラウザには存在しないため globalThis に割り当てる。
  define: {
    global: 'globalThis',
  },
});
