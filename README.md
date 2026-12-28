# The Error Atelier

**English** | [日本語](README.ja.md)

Paste an error message or a stack trace, and the app explains the **cause, location and fix** in Japanese, with a before/after code diff.
A Next.js (TypeScript) frontend talks to a Rust (Actix Web) API, which calls Google's Gemini API.

The page is designed as a workshop: brass gears drawn with three.js sit on cream paper, turn as you scroll, and speed up while an answer is being written.

![Hero with the brass gears and the error form](docs/screenshot-hero.png)

![A diagnosis with cause, location, fix and code diff (sample response)](docs/screenshot-report.png)

| | Stack |
|---|---|
| frontend | Next.js 16 (Pages Router) / React 19 / TypeScript 6 / three.js / GSAP (ScrollTrigger) / axios |
| backend | Rust 1.101 (edition 2024) / Actix Web 4 / reqwest (rustls) / serde |
| AI | Gemini API (`gemini-3.5-flash-lite` by default, JSON output; works on the Google AI Studio free tier) |
| Hosting | Vercel (frontend) / Render (backend, Docker) |

```
Browser ──▶ Next.js (/api/explain) ──▶ Rust / Actix Web (/explain) ──▶ Gemini API
```

The app has no database: errors and answers are not stored.

## Getting started

You need Node.js 20.19+, 22.13+ or 24+, Rust (rustup installs the version in `backend/rust-toolchain.toml`) and a Gemini API key. You can create one for free on the API Keys page of Google AI Studio.

```bash
# backend (http://127.0.0.1:8081)
cd backend
cp .env.example .env   # set GEMINI_API_KEY
cargo run

# frontend (http://localhost:3000)
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Environment variables

`.env` files are not committed. Copy `.env.example` and adjust it.

| File | Variable | Default | Description |
|---|---|---|---|
| `backend/.env` | `GEMINI_API_KEY` | (required) | Gemini API key. If unset, the server still starts and `/explain` returns 503 |
| | `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model to use |
| | `BACKEND_TOKEN` | (empty) | Shared secret. When set, `/explain` accepts only requests that carry it |
| | `BIND_ADDRESS` | `127.0.0.1:8081` | Address to listen on. If it is not set but `PORT` is, the server listens on `0.0.0.0:PORT` |
| `frontend/.env` | `BACKEND_URL` | `http://127.0.0.1:8081` | URL of the backend, without a trailing slash |
| | `BACKEND_TOKEN` | (empty) | Same value as in the backend |

## API (backend)

| Method | Path | Description |
|---|---|---|
| POST | `/explain` | Explain an error. Body: `{ "error": "..." }`, up to 8,000 characters |
| GET | `/health` | Health check (`ok`) |

`/explain` returns `error_type`, `cause`, `location`, `fix`, `code_before` and `code_after`. Errors are returned as `{"message": "..."}`.

## Deployment

### 1. Backend on Render

1. In Render, choose **New > Blueprint** and select this repository. `render.yaml` is loaded.
2. Enter your `GEMINI_API_KEY` when asked.
3. Copy the generated `BACKEND_TOKEN` from the service's **Environment** page.
4. Open `/health` on the service URL and check that it shows `ok`.

On the free plan the service sleeps when idle, so the first request after a break can be slow.

### 2. Frontend on Vercel

1. Choose **Add New > Project**, select this repository and set **Root Directory** to `frontend`.
2. Set `BACKEND_URL` (the Render URL) and `BACKEND_TOKEN` (the value copied above), then deploy.

## Security

- The Gemini key stays in the Rust server and never reaches the browser
- `BACKEND_TOKEN` stops others from calling the Render API directly and using up your Gemini free-tier quota
- On the free tier, Google may use what you send to improve its products, so the page asks users not to paste secrets
- When the free-tier limit is reached, `/explain` returns 429 with a message
- Input length and body size are limited; keys and pasted errors are not written to the log by the app

## Checks

```bash
cd backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd frontend && npm run lint && npm run build
```
