import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

function stripLatexWrappers(raw: string): string {
  let text = raw.trim()

  const fenceMatch = text.match(/^```(?:latex|tex|math)?\s*([\s\S]*?)\s*```$/i)
  if (fenceMatch) {
    text = fenceMatch[1].trim()
  }

  if (text.startsWith('$$') && text.endsWith('$$') && text.length > 4) {
    text = text.slice(2, -2).trim()
  } else if (text.startsWith('\\[') && text.endsWith('\\]') && text.length > 4) {
    text = text.slice(2, -2).trim()
  } else if (text.startsWith('\\(') && text.endsWith('\\)') && text.length > 4) {
    text = text.slice(2, -2).trim()
  } else if (text.startsWith('$') && text.endsWith('$') && text.length > 2) {
    text = text.slice(1, -1).trim()
  }

  return text
}

function localMathOcrPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-math-ocr-api',
    configureServer(server) {
      server.middlewares.use('/api/math-ocr', async (req, res) => {
        const sendJson = (statusCode: number, data: unknown) => {
          res.statusCode = statusCode
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(data))
        }

        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST')
          sendJson(405, { error: 'Method Not Allowed' })
          return
        }

        const rawBaseUrl = env.LLM_BASE_URL?.trim()
        const apiKey = env.LLM_API_KEY?.trim()
        const model = env.LLM_MODEL?.trim() || 'deepseek-ai/DeepSeek-V4.1-Flash-1214'

        if (!rawBaseUrl || !apiKey) {
          sendJson(500, {
            error: 'Thiếu biến môi trường LLM_BASE_URL hoặc LLM_API_KEY trong app/.env.local.',
          })
          return
        }

        let bodyStr = ''
        for await (const chunk of req) {
          bodyStr += chunk
        }

        let parsedBody: { imageDataUrl?: unknown } = {}
        try {
          parsedBody = bodyStr ? JSON.parse(bodyStr) : {}
        } catch {
          sendJson(400, { error: 'Payload JSON không hợp lệ.' })
          return
        }

        const imageDataUrl =
          typeof parsedBody.imageDataUrl === 'string' ? parsedBody.imageDataUrl : ''
        if (!imageDataUrl.startsWith('data:image/')) {
          sendJson(400, { error: 'Ảnh đầu vào không hợp lệ.' })
          return
        }

        const baseUrl = rawBaseUrl.replace(/\/+$/, '')

        try {
          const upstream = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model,
              temperature: 0,
              max_tokens: 2048,
              messages: [
                {
                  role: 'system',
                  content:
                    'You are a math OCR engine. Convert the handwritten mathematical expression in the image into clean KaTeX-compatible LaTeX. Output ONLY the raw LaTeX expression with no markdown fences, no $ or $$ delimiters, and no explanation.',
                },
                {
                  role: 'user',
                  content: [
                    {
                      type: 'text',
                      text: 'Convert the handwritten math formula in this image to LaTeX. Return only the raw LaTeX string.',
                    },
                    {
                      type: 'image_url',
                      image_url: { url: imageDataUrl },
                    },
                  ],
                },
              ],
            }),
          })

          if (!upstream.ok) {
            let errDetail = ''
            try {
              const errJson = (await upstream.json()) as { error?: { message?: string } }
              errDetail = errJson?.error?.message || JSON.stringify(errJson)
            } catch {
              errDetail = await upstream.text().catch(() => '')
            }
            sendJson(upstream.status, {
              error: `Lỗi API (${upstream.status}): ${errDetail || upstream.statusText}`,
            })
            return
          }

          const data = (await upstream.json()) as {
            choices?: Array<{ message?: { content?: string } }>
          }
          const rawContent = data?.choices?.[0]?.message?.content ?? ''
          const latex = stripLatexWrappers(rawContent)

          if (!latex) {
            sendJson(502, {
              error: 'AI không trả về công thức LaTeX nào. Vui lòng vẽ rõ hơn và thử lại.',
            })
            return
          }

          sendJson(200, { latex })
        } catch (err) {
          sendJson(500, {
            error: err instanceof Error ? err.message : 'Lỗi kết nối tới API LLM.',
          })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      localMathOcrPlugin(env),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'prompt',
        injectRegister: false,
        injectManifest: {
          globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,woff,ttf}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        manifest: {
          id: '/blue-board/',
          name: '[Lớp học Vật lý] Cô Thảo - Thầy Sang',
          short_name: 'Lớp Vật lý',
          description:
            'Bảng giảng dạy Vật lý tương tác: Note, PDF, Camera, Thư viện Vật lý & Công thức LaTeX',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'any',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          lang: 'vi',
          icons: [
            {
              src: './icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
  }
})
