export function getColoredToolCursor(
  tool: 'pen' | 'line' | 'fill',
  color: string
): string {
  const c = encodeURIComponent(color);
  // Use white outline if selected color is very dark (#0f172a), otherwise dark outline
  const stroke = color.toLowerCase() === '#0f172a' ? '%23ffffff' : '%230f172a';

  if (tool === 'pen') {
    const svg = `%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z' fill='${c}'/%3E%3Cpath d='m15 5 4 4'/%3E%3C/svg%3E`;
    return `url("data:image/svg+xml,${svg}") 2 22, crosshair`;
  }

  if (tool === 'line') {
    const svg = `%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z' fill='${c}'/%3E%3Cpath d='m14.5 12.5 2-2'/%3E%3Cpath d='m11.5 9.5 2-2'/%3E%3Cpath d='m8.5 6.5 2-2'/%3E%3Cpath d='m17.5 15.5 2-2'/%3E%3C/svg%3E`;
    return `url("data:image/svg+xml,${svg}") 3 6, crosshair`;
  }

  // fill
  const svg = `%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='${stroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z' fill='${c}'/%3E%3Cpath d='m5 2 5 5'/%3E%3Cpath d='M2 13h15'/%3E%3Cpath d='M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z' fill='${c}'/%3E%3C/svg%3E`;
  return `url("data:image/svg+xml,${svg}") 20 20, auto`;
}
