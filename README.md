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

## 公開する（画面は Vercel、Rust は Render）

Vercel は Actix Web のように動き続けるサーバーを置けないため、Rust のバックエンドは Render に置きます。
ブラウザは Vercel の `/api/explain` だけを呼び、そこから Render の Rust サーバーへ転送します。

```
ブラウザ ──▶ Vercel (Next.js, /api/explain) ──▶ Render (Rust, /explain) ──▶ OpenAI API
```

### 1. Render にバックエンドを置く

1. Render にログインし、**New > Blueprint** でこのリポジトリを選ぶ（`render.yaml` が読み込まれる）
2. `OPENAI_API_KEY` を聞かれたら、OpenAI の API キーを入れる
3. 作成後、サービスの **Environment** に自動で作られた `BACKEND_TOKEN` の値を控える
4. サービスの URL（例: `https://error-atelier-backend.onrender.com`）を控え、`/health` を開いて `ok` と出るか確かめる

無料プランは 15 分ほど使われないと止まり、次の 1 回目は起きるまで 1 分ほどかかります。

### 2. Vercel に画面を置く

1. Vercel の **Add New > Project** でこのリポジトリを選ぶ
2. **Root Directory** を `frontend` にする
3. **Environment Variables** に次の 2 つを入れる
   - `BACKEND_URL`: Render のサービスの URL（末尾の `/` なし）
   - `BACKEND_TOKEN`: Render で控えた値
4. **Deploy** を押す

`BACKEND_TOKEN` は、Vercel 以外から Render の API を直接呼ばれて OpenAI の料金を使われないための合言葉です。
ローカルでは設定しなくても動きます。

### 環境変数のまとめ

| 置き場所 | 名前 | 内容 |
|---|---|---|
| Render | `OPENAI_API_KEY` | OpenAI の API キー |
| Render | `OPENAI_MODEL` | 使うモデル（既定 `gpt-4o-mini`） |
| Render | `BACKEND_TOKEN` | 合言葉（Render が自動で作る） |
| Vercel | `BACKEND_URL` | Render のサービスの URL |
| Vercel | `BACKEND_TOKEN` | Render と同じ合言葉 |
