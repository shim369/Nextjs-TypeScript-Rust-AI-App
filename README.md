# The Error Atelier — エラー解説 AI

英語のエラーメッセージやスタックトレースを貼ると、**原因・場所・直し方**と修正コードの差分を日本語で返すアプリです。
クリーム色の紙に真鍮の歯車が置かれた「工房」の雰囲気で、回答を作っている間は歯車が噛み合って回ります。

## 技術構成

- **Next.js / TypeScript**: 画面と API ルート（`/api/explain`）
- **Three.js**: ヒーローの真鍮の歯車（PBR の金属表現・影・噛み合う回転、スクロールとマウスに反応）
- **GSAP + ScrollTrigger**: スクロールに合わせた表示
- **Rust / Actix Web**: バックエンド API（`/explain`）。OpenAI の Chat Completions API を呼び、JSON で解説を返す

```
ブラウザ ──▶ Next.js (/api/explain) ──▶ Rust / Actix Web (/explain) ──▶ OpenAI API
```

## 起動方法

1. バックエンド

   ```bash
   cd backend
   # .env に API キーを書く（ログには出しません）
   echo "OPENAI_API_KEY=sk-..." > .env
   # 任意: 使うモデル（既定は gpt-4o-mini）
   echo "OPENAI_MODEL=gpt-4o-mini" >> .env
   cargo run
   ```

   `127.0.0.1:8081` で起動します（`BIND_ADDRESS` で変更可）。以前の `CHATGPT_API_KEY` も読み込めます。

2. フロントエンド

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   バックエンドの URL を変える場合は `BACKEND_URL` を設定します。

3. ブラウザで http://localhost:3000 を開き、エラーを貼って「解説する」を押します。
