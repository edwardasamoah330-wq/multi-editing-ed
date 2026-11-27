import { AspectRatio, PhotoAsset } from '../types/studio';

export function getAspectDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 900, height: 1600 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '16:9':
    default:
      return { width: 1600, height: 900 };
  }
}

export async function rasterizeSvgToPhotoAsset(
  svgMarkup: string,
  title: string,
  width: number,
  height: number
): Promise<PhotoAsset> {
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to render generated artwork.'));
      el.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

    return {
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: title.slice(0, 40),
      dataUrl,
      width,
      height,
      source: 'ai-generated',
      createdAt: Date.now(),
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function generateOfflineProceduralPhoto(prompt: string, aspectRatio: AspectRatio): PhotoAsset {
  const { width, height } = getAspectDimensions(aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  let seed = 0;
  for (let i = 0; i < prompt.length; i++) {
    seed = (seed * 31 + prompt.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const hue = Math.floor(rand() * 360);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, `hsl(${hue}, 38%, 12%)`);
  skyGrad.addColorStop(0.55, `hsl(${(hue + 24) % 360}, 52%, 28%)`);
  skyGrad.addColorStop(1, `hsl(${(hue + 42) % 360}, 65%, 52%)`);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  const sunX = width * (0.28 + rand() * 0.44);
  const sunY = height * (0.3 + rand() * 0.25);
  const sunRad = Math.min(width, height) * 0.28;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, sunRad);
  glow.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  glow.addColorStop(0.35, 'rgba(245, 158, 11, 0.45)');
  glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  for (let layer = 0; layer < 4; layer++) {
    ctx.beginPath();
    const baseY = height * (0.48 + layer * 0.12);
    ctx.moveTo(0, height);
    ctx.lineTo(0, baseY);
    const steps = 14;
    for (let s = 0; s <= steps; s++) {
      const px = (s / steps) * width;
      const py = baseY - (Math.sin(s * 0.8 + layer * 2 + rand()) * 0.5 + 0.5) * height * (0.12 - layer * 0.015);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = `hsl(${(hue + 10) % 360}, 28%, ${18 - layer * 4}%)`;
    ctx.fill();
  }

  return {
    id: `offline-${Date.now()}`,
    name: prompt.trim().slice(0, 28) || 'Procedural Horizon',
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width,
    height,
    source: 'ai-generated',
    createdAt: Date.now(),
  };
}
