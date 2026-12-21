import katex from 'katex';
import { toCanvas } from 'html-to-image';

export interface RenderedLatex {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

/**
 * Renders a KaTeX LaTeX expression to a transparent HTMLCanvasElement using
 * `html-to-image` (browser-native SVG <foreignObject> layout) on a clean
 * `position: static` inner node inside an offscreen host wrapper.
 */
export async function renderLatexToCanvas(
  latex: string,
  fontSize: number,
  color: string,
  pixelRatio = 2
): Promise<RenderedLatex | null> {
  let html = '';
  try {
    html = katex.renderToString(latex, { throwOnError: false, displayMode: true });
  } catch {
    html = latex;
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-9999px';
  host.style.top = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';

  const target = document.createElement('div');
  target.style.position = 'static';
  target.style.display = 'inline-block';
  target.style.padding = '6px 12px';
  target.style.margin = '0';
  target.style.fontSize = `${fontSize}px`;
  target.style.color = color;
  target.style.background = 'transparent';
  target.innerHTML = html;

  host.appendChild(target);
  document.body.appendChild(host);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const rect = target.getBoundingClientRect();
    const width = Math.max(1, Math.ceil(rect.width));
    const height = Math.max(1, Math.ceil(rect.height));

    const canvas = await toCanvas(target, {
      backgroundColor: 'transparent',
      pixelRatio,
      width,
      height,
      style: {
        margin: '0',
        position: 'static',
      },
    });

    return { canvas, width, height };
  } catch {
    return null;
  } finally {
    document.body.removeChild(host);
  }
}
