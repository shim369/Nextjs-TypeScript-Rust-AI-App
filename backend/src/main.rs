use actix_web::{App, HttpRequest, HttpResponse, HttpServer, Responder, web};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::env;

/// 受け付けるエラーメッセージの最大文字数
const MAX_INPUT_CHARS: usize = 8000;

/// モデルを環境変数で指定しなかったときの既定値
const DEFAULT_MODEL: &str = "gemini-3.5-flash-lite";

const GEMINI_BASE_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_PROMPT: &str = r#"あなたはプログラミングのエラーを日本語で解説するアシスタントです。
ユーザーが貼り付けたエラーメッセージやスタックトレースを読み、次のキーを持つ JSON オブジェクトだけを返してください。
- "error_type": エラーの種類（例: "TypeError"）。分からなければ "Error"。
- "cause": 原因。初心者にも分かる日本語で 1〜3 文。
- "location": エラーが起きた場所（ファイル名と行番号など）。分からなければ "不明"。
- "fix": 直し方。日本語で 1〜3 文。
- "code_before": 直す前のコードの例（1〜5 行）。推測できなければ空文字。
- "code_after": 直した後のコードの例（1〜5 行）。推測できなければ空文字。
エラーに書かれていないことを事実のように書かず、推測のときは「〜の可能性があります」と書いてください。"#;

#[derive(Deserialize)]
struct ExplainRequest {
    error: String,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Explanation {
    error_type: String,
    cause: String,
    location: String,
    fix: String,
    code_before: String,
    code_after: String,
}

#[derive(Serialize)]
struct ErrorBody {
    message: String,
}

struct AppState {
    client: Client,
    /// 未設定でもサーバーは起動し、/explain が設定不足を返す
    api_key: Option<String>,
    model: String,
    /// 設定されていれば、リクエストの x-backend-token がこれと一致するものだけ受け付ける
    backend_token: Option<String>,
}

/// 長さの違いで中身が分からないよう、全体を比べる
fn token_matches(expected: &str, given: &str) -> bool {
    let a = expected.as_bytes();
    let b = given.as_bytes();
    let mut diff = (a.len() != b.len()) as u8;
    for i in 0..a.len().max(b.len()) {
        diff |= a.get(i).copied().unwrap_or(0) ^ b.get(i).copied().unwrap_or(0);
    }
    diff == 0
}

async fn health() -> impl Responder {
    HttpResponse::Ok().body("ok")
}

fn bad_request(message: &str) -> HttpResponse {
    HttpResponse::BadRequest().json(ErrorBody {
        message: message.to_string(),
    })
}

async fn explain(
    http: HttpRequest,
    state: web::Data<AppState>,
    req: web::Json<ExplainRequest>,
) -> impl Responder {
    if let Some(expected) = &state.backend_token {
        let given = http
            .headers()
            .get("x-backend-token")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        if !token_matches(expected, given) {
            return HttpResponse::Unauthorized().json(ErrorBody {
                message: "この API は直接呼び出せません。".to_string(),
            });
        }
    }

    let input = req.error.trim();
    if input.is_empty() {
        return bad_request("エラーメッセージを入力してください。");
    }
    if input.chars().count() > MAX_INPUT_CHARS {
        return bad_request("エラーメッセージが長すぎます。8000 文字以内にしてください。");
    }

    let Some(api_key) = state.api_key.as_deref() else {
        return HttpResponse::ServiceUnavailable().json(ErrorBody {
            message: "サーバーに GEMINI_API_KEY が設定されていません。".to_string(),
        });
    };

    match fetch_explanation(&state, api_key, input).await {
        Ok(explanation) => HttpResponse::Ok().json(explanation),
        Err(FetchError::RateLimited) => HttpResponse::TooManyRequests().json(ErrorBody {
            message: "無料枠の回数の上限に達しました。少し時間をおいてからもう一度お試しください。"
                .to_string(),
        }),
        Err(FetchError::Other(e)) => {
            // API キーや入力本文はログに出さない
            eprintln!("explain failed: {}", e);
            HttpResponse::BadGateway().json(ErrorBody {
                message: "解説を作れませんでした。しばらくしてからもう一度お試しください。"
                    .to_string(),
            })
        }
    }
}

enum FetchError {
    /// Gemini の回数制限（HTTP 429）
    RateLimited,
    Other(String),
}

async fn fetch_explanation(
    state: &AppState,
    api_key: &str,
    input: &str,
) -> Result<Explanation, FetchError> {
    let body = serde_json::json!({
        "systemInstruction": { "parts": [{ "text": SYSTEM_PROMPT }] },
        "contents": [{ "role": "user", "parts": [{ "text": input }] }],
        "generationConfig": { "responseMimeType": "application/json" }
    });
    let url = format!("{}/{}:generateContent", GEMINI_BASE_URL, state.model);

    let response = state
        .client
        .post(&url)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| FetchError::Other(format!("request error: {}", e)))?;

    let status = response.status();
    if status.as_u16() == 429 {
        return Err(FetchError::RateLimited);
    }
    let json: serde_json::Value = response
        .json()
        .await
        .map_err(|e| FetchError::Other(format!("invalid response body: {}", e)))?;

    if !status.is_success() {
        let detail = json["error"]["message"].as_str().unwrap_or("unknown error");
        return Err(FetchError::Other(format!(
            "Gemini API returned {}: {}",
            status, detail
        )));
    }

    if let Some(reason) = json["promptFeedback"]["blockReason"].as_str() {
        return Err(FetchError::Other(format!("prompt blocked: {}", reason)));
    }

    let text = json["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .ok_or_else(|| FetchError::Other("no text in response".to_string()))?;

    serde_json::from_str::<Explanation>(text)
        .map_err(|e| FetchError::Other(format!("invalid JSON from model: {}", e)))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenvy::from_path(".env").ok();

    let api_key = env::var("GEMINI_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty());
    if api_key.is_none() {
        // 止まらずに起動し、原因が分かるようにログを残す
        eprintln!(
            "WARNING: GEMINI_API_KEY is not set. /explain will return 503 until it is set \
             (on Render: Environment > GEMINI_API_KEY)."
        );
    }
    let model = env::var("GEMINI_MODEL")
        .ok()
        .filter(|m| !m.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_MODEL.to_string());
    // BIND_ADDRESS > PORT（Render などが渡す）> ローカル用の既定値
    let bind_address = env::var("BIND_ADDRESS").unwrap_or_else(|_| match env::var("PORT") {
        Ok(port) => format!("0.0.0.0:{}", port),
        Err(_) => "127.0.0.1:8081".to_string(),
    });
    let backend_token = env::var("BACKEND_TOKEN").ok().filter(|t| !t.is_empty());

    println!(
        "Starting server at {} (model: {}, token check: {})",
        bind_address,
        model,
        if backend_token.is_some() { "on" } else { "off" }
    );

    let state = web::Data::new(AppState {
        client: Client::new(),
        api_key,
        model,
        backend_token,
    });

    HttpServer::new(move || {
        App::new()
            .app_data(state.clone())
            .app_data(web::JsonConfig::default().limit(64 * 1024))
            .service(web::resource("/explain").route(web::post().to(explain)))
            .service(web::resource("/health").route(web::get().to(health)))
    })
    .bind(bind_address)?
    .run()
    .await
}
