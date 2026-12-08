// Draw at the book's physical aspect ratio so letters are never stretched.
export function drawSpineTitle(ctx, title, width, height, options = {}) {
  const {
    fontFamily = "'DM Sans', Arial, sans-serif",
    fontWeight = 700,
    fillStyle = '#f3e7cf',
    strokeStyle = '',
    lineWidth = 0,
    maxWidthRatio = .72,
    baseFontSize = 112,
    minFontSize = 62,
    yOffset = 0,
  } = options;
  const text = title.trim().replace(/\s+/g, ' ');
  const maxWidth = height * maxWidthRatio;
  const maxHeight = width - 26;
  const wrap = value => {
    const lines = [];
    let line = '';
    for (const word of value.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; continue; }
      if (line) { lines.push(line); line = ''; }
      for (const character of word) {
        if (line && ctx.measureText(line + character).width > maxWidth) {
          lines.push(line); line = '';
        }
        line += character;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  let fontSize = baseFontSize, lines;
  // Bound work for oversized names; the reader and hover preview retain the full title.
  const excerpt = Array.from(text).slice(0, 200).join('');
  for (; fontSize >= minFontSize; fontSize -= 4) {
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    lines = wrap(excerpt);
    if (lines.length * fontSize * 1.12 <= maxHeight || fontSize === minFontSize) break;
  }
  const maxLines = Math.max(1, Math.floor(maxHeight / (fontSize * 1.12)));
  if (lines.length > maxLines || excerpt.length < text.length) {
    lines = lines.slice(0, maxLines);
    let last = lines.at(-1) || '';
    while (ctx.measureText(`${last}…`).width > maxWidth) last = Array.from(last).slice(0, -1).join('');
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  // Leave the background transparent so the cover's color, grain, and lighting show through.
  ctx.save();
  ctx.translate(width / 2, height / 2 + yOffset);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = fillStyle;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, index) => {
    const y = (index - (lines.length - 1) / 2) * fontSize * 1.12;
    if (strokeStyle && lineWidth > 0) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, 0, y);
    }
    ctx.fillText(line, 0, y);
  });
  ctx.restore();
}
