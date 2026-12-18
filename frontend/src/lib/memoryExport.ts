import { API_BASE_URL, type MemoryCard } from './api'

const CARD_WIDTH = 1080
const CARD_HEIGHT = 1920

async function loadAuthenticatedImage(path: string): Promise<HTMLImageElement> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
  })
  if (!response.ok) {
    throw new Error(`Unable to load memory image (${response.status})`)
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)

  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to decode memory image.'))
    }
    img.src = objectUrl
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  ctx.save()
  drawRoundedRect(ctx, x, y, w, h, radius)
  ctx.clip()

  const imgRatio = img.width / img.height
  const boxRatio = w / h
  let drawW = w
  let drawH = h
  let offsetX = x
  let offsetY = y

  if (imgRatio > boxRatio) {
    drawH = h
    drawW = h * imgRatio
    offsetX = x - (drawW - w) / 2
  } else {
    drawW = w
    drawH = w / imgRatio
    offsetY = y - (drawH - h) / 2
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
  ctx.restore()
}

function drawWrappedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      current = word
      if (lines.length === maxLines - 1) break
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + idx * lineHeight, maxWidth)
  })
}

export async function renderRevealCardToPngBlob(
  eventName: string,
  card: MemoryCard,
): Promise<Blob> {
  const [recipientImg, santaImg, giftImg] = await Promise.all([
    loadAuthenticatedImage(card.recipient_photo_url),
    loadAuthenticatedImage(card.santa_photo_url),
    loadAuthenticatedImage(card.gift_photo_url),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.')
  }

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT)
  grad.addColorStop(0, '#fffdf8')
  grad.addColorStop(0.55, '#f6ebdc')
  grad.addColorStop(1, '#f2dfc8')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  // Outer crimson border & inner gold frame
  ctx.strokeStyle = '#c8302b'
  ctx.lineWidth = 14
  drawRoundedRect(ctx, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 64)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(212, 168, 72, 0.45)'
  ctx.lineWidth = 4
  drawRoundedRect(ctx, 48, 48, CARD_WIDTH - 96, CARD_HEIGHT - 96, 48)
  ctx.stroke()

  // Header
  ctx.textAlign = 'center'
  ctx.fillStyle = '#c8302b'
  ctx.font = 'bold 28px Georgia, serif'
  ctx.fillText('SECRET SANTA MEMORY', CARD_WIDTH / 2, 128)

  ctx.fillStyle = '#4b2e22'
  ctx.font = 'bold 52px Georgia, serif'
  drawWrappedCenteredText(ctx, eventName, CARD_WIDTH / 2, 198, CARD_WIDTH - 160, 62, 2)

  // Divider
  ctx.strokeStyle = 'rgba(200, 48, 43, 0.28)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(96, 290)
  ctx.lineTo(CARD_WIDTH - 96, 290)
  ctx.stroke()

  // Two person cards
  const boxW = 428
  const boxH = 540
  const leftX = 88
  const rightX = 564
  const peopleY = 330

  for (const [x, img, role, name] of [
    [leftX, recipientImg, 'RECEIVED BY', card.recipient_name] as const,
    [rightX, santaImg, 'SECRET SANTA', card.santa_name] as const,
  ]) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
    drawRoundedRect(ctx, x, peopleY, boxW, boxH, 36)
    ctx.fill()
    ctx.strokeStyle = 'rgba(75, 46, 34, 0.14)'
    ctx.lineWidth = 3
    ctx.stroke()

    drawImageCover(ctx, img, x + 24, peopleY + 24, boxW - 48, boxW - 48, 26)

    ctx.fillStyle = '#c8302b'
    ctx.font = 'bold 24px Georgia, serif'
    ctx.fillText(role, x + boxW / 2, peopleY + boxW + 26)

    ctx.fillStyle = '#4b2e22'
    ctx.font = 'bold 34px Georgia, serif'
    ctx.fillText(name, x + boxW / 2, peopleY + boxW + 74, boxW - 40)
  }

  // Prominent Gift section
  const giftY = 910
  const giftW = CARD_WIDTH - 176
  const giftH = 850
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
  drawRoundedRect(ctx, 88, giftY, giftW, giftH, 42)
  ctx.fill()
  ctx.strokeStyle = 'rgba(200, 48, 43, 0.28)'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#9e1f1b'
  ctx.font = 'bold 30px Georgia, serif'
  ctx.fillText('GIFT RECEIVED', CARD_WIDTH / 2, giftY + 56)

  drawImageCover(ctx, giftImg, 118, giftY + 86, giftW - 60, giftH - 116, 28)

  // Footer
  ctx.fillStyle = 'rgba(75, 46, 34, 0.65)'
  ctx.font = 'bold 26px Georgia, serif'
  ctx.fillText('SANTASYNC · CHRISTMAS MEMORIES', CARD_WIDTH / 2, 1840)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to export PNG image.'))
        return
      }
      resolve(blob)
    }, 'image/png')
  })
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'memory'
}

export async function downloadCardAsPng(eventName: string, card: MemoryCard): Promise<void> {
  const blob = await renderRevealCardToPngBlob(eventName, card)
  const filename = `${sanitizeFilename(eventName)}-${sanitizeFilename(card.recipient_name)}.png`
  triggerDownload(blob, filename)
}

export async function downloadAllCardsAsPng(
  eventName: string,
  cards: MemoryCard[],
): Promise<void> {
  for (const card of cards) {
    await downloadCardAsPng(eventName, card)
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}
