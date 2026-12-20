export async function recognizeHandwrittenMath(imageDataUrl: string): Promise<string> {
  const res = await fetch('/api/math-ocr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ imageDataUrl }),
  });

  let data: { latex?: string; error?: string } = {};
  try {
    data = await res.json();
  } catch {
    throw new Error(`Lỗi máy chủ (${res.status}): không đọc được phản hồi.`);
  }

  if (!res.ok) {
    throw new Error(data.error || `Lỗi API (${res.status}): ${res.statusText}`);
  }

  if (!data.latex) {
    throw new Error('AI không trả về công thức LaTeX nào. Vui lòng vẽ rõ hơn và thử lại.');
  }

  return data.latex;
}
