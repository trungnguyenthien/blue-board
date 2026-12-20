interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

function stripLatexWrappers(raw: string): string {
  let text = raw.trim();

  const fenceMatch = text.match(/^```(?:latex|tex|math)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  if (text.startsWith('$$') && text.endsWith('$$') && text.length > 4) {
    text = text.slice(2, -2).trim();
  } else if (text.startsWith('\\[') && text.endsWith('\\]') && text.length > 4) {
    text = text.slice(2, -2).trim();
  } else if (text.startsWith('\\(') && text.endsWith('\\)') && text.length > 4) {
    text = text.slice(2, -2).trim();
  } else if (text.startsWith('$') && text.endsWith('$') && text.length > 2) {
    text = text.slice(1, -1).trim();
  }

  return text;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const rawBaseUrl = process.env.LLM_BASE_URL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model =
    process.env.LLM_MODEL?.trim() || 'deepseek-ai/DeepSeek-V4.1-Flash-1214';

  if (!rawBaseUrl || !apiKey) {
    res.status(500).json({
      error: 'Thiếu biến môi trường LLM_BASE_URL hoặc LLM_API_KEY trên server.',
    });
    return;
  }

  let parsedBody: { imageDataUrl?: unknown } = {};
  try {
    if (typeof req.body === 'string') {
      parsedBody = JSON.parse(req.body);
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as { imageDataUrl?: unknown };
    }
  } catch {
    res.status(400).json({ error: 'Payload JSON không hợp lệ.' });
    return;
  }

  const imageDataUrl =
    typeof parsedBody.imageDataUrl === 'string' ? parsedBody.imageDataUrl : '';
  if (!imageDataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Ảnh đầu vào không hợp lệ.' });
    return;
  }

  const baseUrl = rawBaseUrl.replace(/\/+$/, '');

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
    });

    if (!upstream.ok) {
      let errDetail = '';
      try {
        const errJson = await upstream.json();
        errDetail = errJson?.error?.message || JSON.stringify(errJson);
      } catch {
        errDetail = await upstream.text().catch(() => '');
      }
      res.status(upstream.status).json({
        error: `Lỗi API (${upstream.status}): ${errDetail || upstream.statusText}`,
      });
      return;
    }

    const data = await upstream.json();
    const rawContent: string = data?.choices?.[0]?.message?.content ?? '';
    const latex = stripLatexWrappers(rawContent);

    if (!latex) {
      res.status(502).json({
        error: 'AI không trả về công thức LaTeX nào. Vui lòng vẽ rõ hơn và thử lại.',
      });
      return;
    }

    res.status(200).json({ latex });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Lỗi kết nối tới API LLM.',
    });
  }
}
