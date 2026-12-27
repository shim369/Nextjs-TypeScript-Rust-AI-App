use actix_web::{web, App, HttpResponse, HttpServer, Responder};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::env;

/// 受け付けるエラーメッセージの最大文字数
const MAX_INPUT_CHARS: usize = 8000;

/// モデルを環境変数で指定しなかったときの既定値
const DEFAULT_MODEL: &str = "gpt-4o-mini";

const OPENAI_URL: &str = "https://api.openai.com/v1/chat/completions";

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
    api_key: String,
    model: String,
}

fn bad_request(message: &str) -> HttpResponse {
    HttpResponse::BadRequest().json(ErrorBody {
        message: message.to_string(),
    })
}

async fn explain(state: web::Data<AppState>, req: web::Json<ExplainRequest>) -> impl Responder {
    let input = req.error.trim();
    if input.is_empty() {
        return bad_request("エラーメッセージを入力してください。");
    }
    if input.chars().count() > MAX_INPUT_CHARS {
        return bad_request("エラーメッセージが長すぎます。8000 文字以内にしてください。");
    }

    match fetch_explanation(&state, input).await {
        Ok(explanation) => HttpResponse::Ok().json(explanation),
        Err(e) => {
            // API キーや入力本文はログに出さない
            eprintln!("explain failed: {}", e);
            HttpResponse::BadGateway().json(ErrorBody {
                message: "解説を作れませんでした。しばらくしてからもう一度お試しください。".to_string(),
            })
        }
    }
}

async fn fetch_explanation(state: &AppState, input: &str) -> Result<Explanation, String> {
    let body = serde_json::json!({
        "model": state.model,
        "response_format": { "type": "json_object" },
        "messages": [
            { "role": "system", "content": SYSTEM_PROMPT },
            { "role": "user", "content": input }
        ]
    });

    let response = state
        .client
        .post(OPENAI_URL)
        .bearer_auth(&state.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request error: {}", e))?;

    let status = response.status();
    let json: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("invalid response body: {}", e))?;

    if !status.is_success() {
        let detail = json["error"]["message"].as_str().unwrap_or("unknown error");
        return Err(format!("OpenAI API returned {}: {}", status, detail));
    }

    let content = json["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| "no content in response".to_string())?;

    serde_json::from_str::<Explanation>(content).map_err(|e| format!("invalid JSON from model: {}", e))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv::from_path(".env").ok();

    // OPENAI_API_KEY を優先し、なければ以前の名前 CHATGPT_API_KEY を使う
    let api_key = env::var("OPENAI_API_KEY")
        .or_else(|_| env::var("CHATGPT_API_KEY"))
        .expect("OPENAI_API_KEY (or CHATGPT_API_KEY) must be set");
    let model = env::var("OPENAI_MODEL").unwrap_or_else(|_| DEFAULT_MODEL.to_string());
    let bind_address = env::var("BIND_ADDRESS").unwrap_or_else(|_| "127.0.0.1:8081".to_string());

    println!("Starting server at {} (model: {})", bind_address, model);

    let state = web::Data::new(AppState {
        client: Client::new(),
        api_key,
        model,
    });

    HttpServer::new(move || {
        App::new()
            .app_data(state.clone())
            .app_data(web::JsonConfig::default().limit(64 * 1024))
            .service(web::resource("/explain").route(web::post().to(explain)))
    })
    .bind(bind_address)?
    .run()
    .await
}
