import Head from 'next/head'
import dynamic from 'next/dynamic'
import { Noto_Serif_JP } from 'next/font/google'
import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import styles from '@/styles/Home.module.css'
import LoadingGears from '@/components/LoadingGears'
import type { Explanation } from './api/explain'

// three.js はブラウザでだけ動かす
const GearScene = dynamic(() => import('@/components/GearScene'), { ssr: false })

const serif = Noto_Serif_JP({ weight: ['400', '700'], subsets: ['latin'], display: 'swap' })

const SAMPLE = `TypeError: Cannot read properties of undefined (reading 'map')
    at Home (pages/index.tsx:42:18)
    at renderWithHooks (react-dom.development.js:16305:18)`

type Status = 'idle' | 'loading' | 'done' | 'error'

const STEPS = [
  { num: 'I', title: '読む', lines: ['Next.js が', 'エラーを受け取る'] },
  { num: 'II', title: '探す', lines: ['Rust が', '要点をまとめて渡す'] },
  { num: 'III', title: '直す', lines: ['Gemini が', '直し方を書く'] },
]

function today() {
  const d = new Date()
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`
}

function lines(text: string) {
  return text.split('\n').filter((l) => l.trim() !== '')
}

export default function Home() {
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<Explanation | null>(null)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const [reportNo, setReportNo] = useState(41)
  const reportRef = useRef<HTMLElement>(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const ctx = gsap.context(() => {
      gsap.from('[data-reveal]', {
        y: 28,
        opacity: 0,
        duration: 0.9,
        ease: 'power2.out',
        stagger: 0.12,
        scrollTrigger: { trigger: reportRef.current, start: 'top 78%' },
      })
    })
    return () => ctx.revert()
  }, [])

  const handleExplain = async () => {
    if (!input.trim() || status === 'loading') return
    setStatus('loading')
    setResult(null)
    setMessage('')
    setCopied(false)
    reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    try {
      const response = await axios.post<Explanation>('/api/explain', { error: input })
      setResult(response.data)
      setReportNo((n) => n + 1)
      setStatus('done')
    } catch (e) {
      const text =
        axios.isAxiosError(e) && e.response?.data?.message
          ? String(e.response.data.message)
          : '解説を作れませんでした。もう一度お試しください。'
      setMessage(text)
      setStatus('error')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleExplain()
  }

  const handleCopy = async () => {
    if (!result?.code_after) return
    try {
      await navigator.clipboard.writeText(result.code_after)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  return (
    <>
      <Head>
        <title>The Error Atelier — エラーを、ていねいにほどく。</title>
        <meta
          name="description"
          content="エラーメッセージを貼るだけで、原因・場所・直し方を日本語で解説します。Next.js × Rust × Gemini。"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className={`${styles.page} ${serif.className}`}>
        <header className={styles.masthead}>
          <div className={styles.mastRow}>
            <span className={styles.brand}>ChatGPT Demo</span>
            <span className={styles.title}>THE ERROR ATELIER</span>
            <nav className={styles.nav}>
              <a href="#report">仕組み</a>
              <a href="#report">使用例</a>
              <a href="https://github.com/shim369/Nextjs-TypeScript-Rust-ChatGPT-App" target="_blank" rel="noreferrer">
                GitHub
              </a>
            </nav>
          </div>
          <div className={styles.doubleRule} />
          <div className={styles.subRow}>
            <span>No. 01</span>
            <span>Next.js · Rust · Gemini</span>
            <span>{new Date().getFullYear()}</span>
          </div>
        </header>

        <main>
          <section className={styles.hero}>
            <div className={styles.heroText}>
              <p className={styles.kicker}>I.　ERROR EXPLAINER</p>
              <h1 className={styles.headline}>
                <span>エラーを、</span>
                <span>ていねいに</span>
                <span className={styles.accent}>ほどく。</span>
              </h1>
              <p className={styles.lead}>
                英語のエラーを貼るだけで、原因・場所・直し方を
                <br />
                職人のように一つずつ、日本語で読み解きます。
              </p>

              <div className={styles.card}>
                <div className={styles.cardHead}>
                  <label htmlFor="error-input">ERROR LOG</label>
                  <button type="button" className={styles.sample} onClick={() => setInput(SAMPLE)}>
                    例を入れる
                  </button>
                </div>
                <textarea
                  id="error-input"
                  className={styles.textarea}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="ここにエラーメッセージを貼り付け"
                  spellCheck={false}
                  rows={5}
                />
                <div className={styles.cardFoot}>
                  <span className={styles.hint}>⌘ / Ctrl + Enter でも送れます</span>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={handleExplain}
                    disabled={!input.trim() || status === 'loading'}
                  >
                    {status === 'loading' ? '解析中…' : '解説する　→'}
                  </button>
                </div>
              </div>
              <p className={styles.notice}>
                貼った内容は Google の Gemini API に送られ、無料枠では Google のサービス改善に使われることがあります。
                パスワードや API キーなど、秘密の情報は貼らないでください。
              </p>
            </div>

            <figure className={styles.figure}>
              <div className={styles.canvas}>
                <GearScene busy={status === 'loading'} />
              </div>
              <figcaption className={styles.caption}>
                <b>図 1</b>　解析機構　─　三枚の歯車が、エラーを読み・探し・直す。
              </figcaption>
            </figure>
          </section>

          <div className={styles.divider} aria-hidden="true">
            <span>◆</span>
          </div>

          <section id="report" ref={reportRef} className={styles.report}>
            <div className={styles.reportHead} data-reveal>
              <span className={styles.roman}>II.</span>
              <div>
                <h2>診断書</h2>
                <p>スクロールに合わせて歯車が噛み合い、解説が一行ずつ組み上がります。</p>
              </div>
            </div>

            <div className={styles.reportBody}>
              <div className={styles.side}>
                <ol className={styles.steps}>
                  {STEPS.map((s) => (
                    <li key={s.num} data-reveal>
                      <span className={styles.stepNum}>{s.num}</span>
                      <span className={styles.stepTitle}>{s.title}</span>
                      <span className={styles.stepText}>
                        {s.lines[0]}
                        <br />
                        {s.lines[1]}
                      </span>
                    </li>
                  ))}
                </ol>
                <blockquote className={styles.quote} data-reveal>
                  「読めないエラー」を、
                  <br />
                  「直せるエラー」に。
                  <small>回答を作っている間は、上の歯車が速く噛み合います。</small>
                </blockquote>
              </div>

              <article className={styles.sheet} data-reveal aria-busy={status === 'loading'}>
                <div className={styles.sheetInner}>
                  <header className={styles.sheetHead}>
                    <span>DIAGNOSIS No. {String(reportNo).padStart(4, '0')}</span>
                    {result && status === 'done' && <span className={styles.errType}>{result.error_type}</span>}
                  </header>

                  {status === 'idle' && (
                    <p className={styles.placeholder}>
                      エラーを貼って「解説する」を押すと、ここに診断書が組み上がります。
                    </p>
                  )}

                  {status === 'loading' && <LoadingGears />}

                  {status === 'error' && <p className={styles.errorMsg}>{message}</p>}

                  {status === 'done' && result && (
                    <div className={styles.result}>
                      <div className={styles.stamp} aria-hidden="true">
                        <span>解析済</span>
                        <small>{today()}</small>
                      </div>
                      <dl className={styles.fields}>
                        <div style={{ animationDelay: '0s' }}>
                          <dt>原因</dt>
                          <dd>{result.cause}</dd>
                        </div>
                        <div style={{ animationDelay: '0.15s' }}>
                          <dt>場所</dt>
                          <dd>{result.location}</dd>
                        </div>
                        <div style={{ animationDelay: '0.3s' }}>
                          <dt>直し方</dt>
                          <dd>{result.fix}</dd>
                        </div>
                      </dl>
                      {(result.code_before || result.code_after) && (
                        <pre className={styles.diff} style={{ animationDelay: '0.45s' }}>
                          {lines(result.code_before).map((line, i) => (
                            <span key={`b${i}`} className={styles.minus}>
                              {`− ${line}\n`}
                            </span>
                          ))}
                          {lines(result.code_after).map((line, i) => (
                            <span key={`a${i}`} className={styles.plus}>
                              {`+ ${line}\n`}
                            </span>
                          ))}
                        </pre>
                      )}
                      <div className={styles.sheetFoot}>
                        <button
                          type="button"
                          className={styles.outline}
                          onClick={handleCopy}
                          disabled={!result.code_after}
                        >
                          {copied ? 'コピーしました' : 'コードをコピー'}
                        </button>
                        <button type="button" className={styles.link} onClick={scrollTop}>
                          別のエラーを読む　→
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            </div>
          </section>
        </main>

        <footer className={styles.footer}>
          <span>ChatGPT Demo — The Error Atelier</span>
          <button type="button" className={styles.link} onClick={scrollTop}>
            ↑ ページの先頭へ
          </button>
        </footer>
      </div>
    </>
  )
}
