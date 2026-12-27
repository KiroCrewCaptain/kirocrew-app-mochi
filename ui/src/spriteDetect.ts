/**
 * Guesses a sprite sheet's frame size from its fully transparent lines.
 */
/** The most common distance between the empty lines. */
function bestInterval(positions: number[], totalSize: number): number {
  if (positions.length === 0) return totalSize
  const gaps: number[] = []
  let prev = 0
  for (const p of positions) {
    if (p > prev) gaps.push(p - prev)
    prev = p + 1
  }
  if (prev < totalSize) gaps.push(totalSize - prev)

  const freq = new Map<number, number>()
  for (const g of gaps) {
    const key = g
    freq.set(key, (freq.get(key) || 0) + 1)
  }

  let best = totalSize
  let bestCount = 0
  for (const [size, count] of freq) {
    if (count > bestCount || (count === bestCount && size < best)) {
      best = size
      bestCount = count
    }
  }
  return best
}

export function detectFrameSize(imageData: ImageData): { frameWidth: number; frameHeight: number; offsetY: number } {
  const { width, height, data } = imageData

  const transparentCols: number[] = []
  for (let x = 0; x < width; x++) {
    let allTransparent = true
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] > 10) { allTransparent = false; break }
    }
    if (allTransparent) transparentCols.push(x)
  }

  const transparentRows: number[] = []
  for (let y = 0; y < height; y++) {
    let allTransparent = true
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 10) { allTransparent = false; break }
    }
    if (allTransparent) transparentRows.push(y)
  }

  const colLines = findGridLines(transparentCols)
  const rowLines = findGridLines(transparentRows)

  const frameWidth = bestInterval(colLines, width)
  const frameHeight = bestInterval(rowLines, height)

  let offsetY = 0
  for (let y = 0; y < height; y++) {
    if (!transparentRows.includes(y)) break
    offsetY = y + 1
  }

  return { frameWidth, frameHeight, offsetY }
}

/** The middle of each run of neighbouring positions. */
function findGridLines(positions: number[]): number[] {
  if (positions.length === 0) return []
  const lines: number[] = []
  let start = positions[0]
  let end = positions[0]
  for (let i = 1; i < positions.length; i++) {
    if (positions[i] === end + 1) {
      end = positions[i]
    } else {
      lines.push(Math.floor((start + end) / 2))
      start = positions[i]
      end = positions[i]
    }
  }
  lines.push(Math.floor((start + end) / 2))
  return lines
}
