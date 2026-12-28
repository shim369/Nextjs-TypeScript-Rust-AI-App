import type { NextApiRequest, NextApiResponse } from 'next'
import axios from 'axios'

export type Explanation = {
  error_type: string
  cause: string
  location: string
  fix: string
  code_before: string
  code_after: string
}

type ErrorBody = { message: string }

const MAX_INPUT_CHARS = 8000

export default async function handler(req: NextApiRequest, res: NextApiResponse<Explanation | ErrorBody>) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ message: 'POST だけを受け付けます。' })
  }

  const error = typeof req.body?.error === 'string' ? req.body.error.trim() : ''
  if (!error) return res.status(400).json({ message: 'エラーメッセージを入力してください。' })
  if (error.length > MAX_INPUT_CHARS) {
    return res.status(400).json({ message: 'エラーメッセージが長すぎます。8000 文字以内にしてください。' })
  }

  const backendUrl = process.env.BACKEND_URL || 'http://127.0.0.1:8081'
  try {
    // Rust のバックエンド API に転送する
    // 無料プランの Render は止まっていると起きるまで時間がかかるので、長めに待つ
    const headers = process.env.BACKEND_TOKEN ? { 'x-backend-token': process.env.BACKEND_TOKEN } : undefined
    const response = await axios.post<Explanation>(`${backendUrl}/explain`, { error }, { timeout: 55_000, headers })
    return res.status(200).json(response.data)
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.data?.message) {
      return res.status(e.response.status).json({ message: e.response.data.message })
    }
    console.error('explain proxy failed:', axios.isAxiosError(e) ? e.message : e)
    return res.status(502).json({ message: 'バックエンドにつながりませんでした。Rust のサーバーが起動しているか確認してください。' })
  }
}
