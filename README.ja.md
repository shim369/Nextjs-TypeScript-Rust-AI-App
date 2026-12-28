# The Error Atelier

[English](README.md) | **日本語**

エラーメッセージやスタックトレースを貼ると、**原因・場所・直し方**と修正前後のコードの差分を日本語で返すアプリです。
画面は Next.js(TypeScript)、API は Rust(Actix Web)で、Rust から Google の Gemini API を呼びます。

デザインは「工房」がテーマです。クリーム色の紙に three.js で描いた真鍮の歯車が置かれ、スクロールで回り、回答を作っている間は速く回ります。

![真鍮の歯車とエラーの入力欄](docs/screenshot-hero.png)

![原因・場所・直し方と差分をまとめた診断書(サンプルの回答)](docs/screenshot-report.png)

| | 技術 |
|---|---|
| frontend | Next.js 16(Pages Router)/ React 19 / TypeScript 6 / three.js / GSAP(ScrollTrigger)/ axios |
| backend | Rust 1.101(edition 2024)/ Actix Web 4 / reqwest(rustls)/ serde |
| AI | Gemini API(既定は `gemini-3.5-flash-lite`、JSON で出力。Google AI Studio の無料枠で使える) |
| 公開先 | Vercel(frontend)/ Render(backend、Docker) |

```
ブラウザ ──▶ Next.js (/api/explain) ──▶ Rust / Actix Web (/explain) ──▶ Gemini API
```

データベースは使っていません。貼り付けたエラーと回答は保存しません。

## 起動方法

Node.js 20.19 以上・22.13 以上・24 以上のいずれか、Rust(`backend/rust-toolchain.toml` の版を rustup が入れます)、Gemini の API キーが必要です。キーは Google AI Studio の API Keys のページで無料で作れます。

```bash
# backend (http://127.0.0.1:8081)
cd backend
cp .env.example .env   # GEMINI_API_KEY を書く
cargo run

# frontend (http://localhost:3000)
cd frontend
cp .env.example .env
npm install
npm run dev
```

## 環境変数

`.env` はコミットしません。`.env.example` をコピーして使います。

| ファイル | 変数 | 既定値 | 内容 |
|---|---|---|---|
| `backend/.env` | `GEMINI_API_KEY` | (必須) | Gemini の API キー。未設定でもサーバーは起動し、`/explain` は 503 を返す |
| | `GEMINI_MODEL` | `gemini-3.5-flash-lite` | 使うモデル |
| | `BACKEND_TOKEN` | (空) | 合言葉。設定すると、同じ値を送ったリクエストだけ `/explain` が受け付ける |
| | `BIND_ADDRESS` | `127.0.0.1:8081` | 待ち受けるアドレス。未設定で `PORT` があれば `0.0.0.0:PORT` |
| `frontend/.env` | `BACKEND_URL` | `http://127.0.0.1:8081` | バックエンドの URL(末尾の `/` なし) |
| | `BACKEND_TOKEN` | (空) | バックエンドと同じ値 |

## API(backend)

| メソッド | パス | 内容 |
|---|---|---|
| POST | `/explain` | エラーを解説する。本文は `{ "error": "..." }`、8,000 文字まで |
| GET | `/health` | 動作確認(`ok`) |

`/explain` は `error_type`・`cause`・`location`・`fix`・`code_before`・`code_after` を返します。失敗時は `{"message": "..."}` を返します。

## 公開する

### 1. Render にバックエンドを置く

1. Render で **New > Blueprint** からこのリポジトリを選ぶ(`render.yaml` が読み込まれる)
2. 聞かれたら `GEMINI_API_KEY` を入れる
3. サービスの **Environment** で、自動で作られた `BACKEND_TOKEN` を控える
4. サービスの URL の `/health` を開き、`ok` と出るか確かめる

無料プランは使われないと止まるため、しばらくぶりの 1 回目は時間がかかることがあります。

### 2. Vercel に画面を置く

1. **Add New > Project** でこのリポジトリを選び、**Root Directory** を `frontend` にする
2. `BACKEND_URL`(Render の URL)と `BACKEND_TOKEN`(控えた値)を設定してデプロイする

## セキュリティ

- Gemini の API キーは Rust のサーバーだけが持ち、ブラウザには渡さない
- `BACKEND_TOKEN` で、Render の API を直接呼ばれて Gemini の無料枠の回数を使われるのを防ぐ
- 無料枠では、送った内容が Google のサービス改善に使われることがあるため、画面に「秘密の情報は貼らない」と表示している
- 無料枠の回数の上限に達したときは、`/explain` が 429 と案内のメッセージを返す
- 入力の文字数と本文のサイズを制限し、アプリは API キーや貼り付けたエラーをログに書かない

## 確認

```bash
cd backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd frontend && npm run lint && npm run build
```
