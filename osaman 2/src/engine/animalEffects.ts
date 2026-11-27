import { VideoEffectsConfig } from '../types/studio';

function hashFloat(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  flap: number,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = size * 0.28;

  const wingSpan = 0.25 + 0.75 * Math.abs(flap);
  const palettes = [
    ['#F59E0B', '#D97706', '#FEF3C7'],
    ['#38BDF8', '#0284C7', '#E0F2FE'],
    ['#FB7185', '#E11D48', '#FFE4E6'],
  ];
  const [c1, c2, spot] = palettes[variant % palettes.length];

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * wingSpan, 1);

    const fg = ctx.createLinearGradient(0, -size * 0.5, size * 0.9, size * 0.1);
    fg.addColorStop(0, c1);
    fg.addColorStop(1, c2);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.1);
    ctx.bezierCurveTo(size * 0.45, -size * 0.85, size * 1.1, -size * 0.5, size * 0.85, size * 0.05);
    ctx.bezierCurveTo(size * 0.55, size * 0.22, size * 0.2, size * 0.14, 0, size * 0.06);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.stroke();

    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.04);
    ctx.bezierCurveTo(size * 0.65, size * 0.08, size * 0.72, size * 0.65, size * 0.28, size * 0.72);
    ctx.bezierCurveTo(size * 0.08, size * 0.68, size * 0.02, size * 0.35, 0, size * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.arc(size * 0.56, -size * 0.32, size * 0.075, 0, Math.PI * 2);
    ctx.arc(size * 0.42, size * 0.42, size * 0.055, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.05, size * 0.07, size * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.beginPath();
  ctx.moveTo(-size * 0.02, -size * 0.28);
  ctx.quadraticCurveTo(-size * 0.18, -size * 0.52, -size * 0.25, -size * 0.56);
  ctx.moveTo(size * 0.02, -size * 0.28);
  ctx.quadraticCurveTo(size * 0.18, -size * 0.52, size * 0.25, -size * 0.56);
  ctx.stroke();

  ctx.restore();
}

function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  size: number,
  flapPhase: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;

  const wingY = Math.sin(flapPhase) * size * 0.58;
  const tipY = Math.sin(flapPhase - 0.55) * size * 0.72;

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(-size * 0.05, -size * 0.04);
  ctx.quadraticCurveTo(size * 0.18, -wingY * 0.95 - size * 0.18, size * 0.58, -tipY * 0.85 - size * 0.12);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.34, size * 0.11, -0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-size * 0.28, 0);
  ctx.lineTo(-size * 0.54, -size * 0.12);
  ctx.lineTo(-size * 0.48, size * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(size * 0.32, -size * 0.05, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.4, -size * 0.07);
  ctx.lineTo(size * 0.54, -size * 0.03);
  ctx.lineTo(size * 0.4, size * 0.01);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.05, 0);
  ctx.quadraticCurveTo(-size * 0.15, -wingY - size * 0.12, -size * 0.55, -tipY - size * 0.05);
  ctx.stroke();

  ctx.restore();
}

function drawFirefly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pulse: number,
  flutter: number
) {
  ctx.save();
  ctx.translate(x, y);

  const glowR = size * (2.4 + pulse * 2.0);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
  grad.addColorStop(0, `rgba(253, 224, 71, ${0.42 + pulse * 0.5})`);
  grad.addColorStop(0.35, `rgba(163, 230, 53, ${0.18 + pulse * 0.28})`);
  grad.addColorStop(1, 'rgba(163, 230, 53, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, glowR, 0, Math.PI * 2);
  ctx.fill();

  const wingSpread = 0.4 + Math.abs(Math.sin(flutter)) * 0.7;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.32 * wingSpread, -size * 0.25, size * 0.38, size * 0.14, -0.5, 0, Math.PI * 2);
  ctx.ellipse(size * 0.32 * wingSpread, -size * 0.25, size * 0.38, size * 0.14, 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(254, 249, 195, ${0.7 + pulse * 0.3})`;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawKoiFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  swimPhase: number,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const rippleProgress = (swimPhase * 0.15) % 1;
  ctx.strokeStyle = `rgba(226, 232, 240, ${0.22 * (1 - rippleProgress)})`;
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.beginPath();
  ctx.ellipse(0, 0, size * (0.9 + rippleProgress * 0.7), size * (0.45 + rippleProgress * 0.4), 0, 0, Math.PI * 2);
  ctx.stroke();

  const tailWag = Math.sin(swimPhase) * size * 0.24;
  const bodyColor = variant % 3 === 0 ? '#F8FAFC' : variant % 3 === 1 ? '#FB923C' : '#FACC15';
  const spotColor = variant % 3 === 0 ? '#EF4444' : variant % 3 === 1 ? '#F8FAFC' : '#1E293B';

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = size * 0.2;

  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.beginPath();
  ctx.ellipse(size * 0.18, -size * 0.28, size * 0.22, size * 0.1, -0.5 + Math.sin(swimPhase) * 0.2, 0, Math.PI * 2);
  ctx.ellipse(size * 0.18, size * 0.28, size * 0.22, size * 0.1, 0.5 - Math.sin(swimPhase) * 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.52, tailWag * 0.5);
  ctx.quadraticCurveTo(-size * 0.85, tailWag - size * 0.32, -size * 1.05, tailWag - size * 0.22);
  ctx.quadraticCurveTo(-size * 0.88, tailWag, -size * 1.05, tailWag + size * 0.22);
  ctx.quadraticCurveTo(-size * 0.85, tailWag + size * 0.32, -size * 0.52, tailWag * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(size * 0.65, 0);
  ctx.bezierCurveTo(size * 0.45, -size * 0.28, -size * 0.1, -size * 0.24 + tailWag * 0.15, -size * 0.58, tailWag * 0.5);
  ctx.bezierCurveTo(-size * 0.1, size * 0.24 + tailWag * 0.15, size * 0.45, size * 0.28, size * 0.65, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = spotColor;
  ctx.beginPath();
  ctx.ellipse(size * 0.25, -size * 0.03, size * 0.16, size * 0.11, 0.2, 0, Math.PI * 2);
  ctx.ellipse(-size * 0.15, size * 0.04 + tailWag * 0.18, size * 0.14, size * 0.09, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDeer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  size: number,
  stridePhase: number,
  hasAntlers: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);

  const bob = Math.abs(Math.sin(stridePhase)) * size * 0.08;
  ctx.translate(0, -bob);

  ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.lineWidth = Math.max(1.5, size * 0.075);
  ctx.lineCap = 'round';

  const f1 = Math.sin(stridePhase) * 0.55;
  const f2 = Math.sin(stridePhase + Math.PI) * 0.55;
  const legs = [
    { ox: size * 0.26, ang: f1 },
    { ox: size * 0.18, ang: f2 },
    { ox: -size * 0.24, ang: -f1 },
    { ox: -size * 0.3, ang: -f2 },
  ];
  for (const leg of legs) {
    ctx.beginPath();
    ctx.moveTo(leg.ox, size * 0.1);
    const kx = leg.ox + Math.sin(leg.ang) * size * 0.22;
    const ky = size * 0.34;
    ctx.lineTo(kx, ky);
    ctx.lineTo(kx + Math.sin(leg.ang * 0.7 - 0.15) * size * 0.18, size * 0.58);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(0, size * 0.06, size * 0.38, size * 0.16, -0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-size * 0.35, -size * 0.02);
  ctx.lineTo(-size * 0.48, -size * 0.14);
  ctx.lineTo(-size * 0.38, size * 0.06);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.22, -size * 0.04);
  ctx.lineTo(size * 0.42, -size * 0.36);
  ctx.lineTo(size * 0.5, -size * 0.32);
  ctx.lineTo(size * 0.34, size * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(size * 0.5, -size * 0.35, size * 0.13, size * 0.07, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.41, -size * 0.39);
  ctx.lineTo(size * 0.34, -size * 0.52);
  ctx.lineTo(size * 0.47, -size * 0.43);
  ctx.closePath();
  ctx.fill();

  if (hasAntlers) {
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.beginPath();
    ctx.moveTo(size * 0.43, -size * 0.42);
    ctx.quadraticCurveTo(size * 0.38, -size * 0.65, size * 0.26, -size * 0.72);
    ctx.moveTo(size * 0.38, -size * 0.56);
    ctx.lineTo(size * 0.5, -size * 0.68);
    ctx.moveTo(size * 0.34, -size * 0.65);
    ctx.lineTo(size * 0.42, -size * 0.76);
    ctx.stroke();
  }

  ctx.restore();
}

function drawDog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  size: number,
  walkPhase: number,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);

  const bob = Math.abs(Math.sin(walkPhase)) * size * 0.06;
  ctx.translate(0, -bob);

  const coats = ['#92400E', '#D97706', '#1E293B'];
  const fur = coats[variant % coats.length];
  ctx.fillStyle = fur;
  ctx.strokeStyle = fur;
  ctx.lineCap = 'round';

  // Wagging tail
  ctx.lineWidth = Math.max(1.5, size * 0.075);
  const wag = Math.sin(walkPhase * 1.8) * size * 0.16;
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, -size * 0.04);
  ctx.quadraticCurveTo(-size * 0.5, -size * 0.26 + wag, -size * 0.46, -size * 0.34 + wag);
  ctx.stroke();

  // Legs
  ctx.lineWidth = Math.max(1.8, size * 0.09);
  const a1 = Math.sin(walkPhase) * size * 0.18;
  const a2 = Math.sin(walkPhase + Math.PI) * size * 0.18;
  ctx.beginPath();
  ctx.moveTo(size * 0.24, size * 0.08);
  ctx.lineTo(size * 0.24 + a1, size * 0.4);
  ctx.moveTo(size * 0.14, size * 0.08);
  ctx.lineTo(size * 0.14 + a2, size * 0.4);
  ctx.moveTo(-size * 0.22, size * 0.08);
  ctx.lineTo(-size * 0.22 - a1, size * 0.4);
  ctx.moveTo(-size * 0.3, size * 0.08);
  ctx.lineTo(-size * 0.3 - a2, size * 0.4);
  ctx.stroke();

  // Body & chest
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.36, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck, head, snout & floppy ear
  const hx = size * 0.36;
  const hy = -size * 0.18;
  ctx.beginPath();
  ctx.arc(hx, hy, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + size * 0.14, hy + size * 0.03, size * 0.11, size * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  // Floppy ear
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(hx - size * 0.06, hy + size * 0.03, size * 0.06, size * 0.13, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Collar
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = Math.max(1.5, size * 0.045);
  ctx.beginPath();
  ctx.moveTo(size * 0.22, -size * 0.1);
  ctx.lineTo(size * 0.32, -size * 0.04);
  ctx.stroke();

  ctx.restore();
}

function drawHorse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  size: number,
  stridePhase: number,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);

  const bob = Math.abs(Math.sin(stridePhase)) * size * 0.07;
  ctx.translate(0, -bob);

  const coats = ['#451A03', '#1C1917', '#78350F'];
  const coat = coats[variant % coats.length];
  ctx.fillStyle = coat;
  ctx.strokeStyle = coat;
  ctx.lineCap = 'round';

  // Flowing tail
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(2, size * 0.08);
  const tailWave = Math.sin(stridePhase) * size * 0.12;
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.04);
  ctx.quadraticCurveTo(-size * 0.68, size * 0.08 + tailWave, -size * 0.72, size * 0.34 + tailWave);
  ctx.stroke();

  // 4 articulated legs
  ctx.strokeStyle = coat;
  ctx.lineWidth = Math.max(2, size * 0.08);
  const s1 = Math.sin(stridePhase) * 0.58;
  const s2 = Math.sin(stridePhase + Math.PI) * 0.58;
  const legs = [
    { ox: size * 0.28, ang: s1 },
    { ox: size * 0.2, ang: s2 },
    { ox: -size * 0.26, ang: -s1 },
    { ox: -size * 0.34, ang: -s2 },
  ];
  for (const leg of legs) {
    ctx.beginPath();
    ctx.moveTo(leg.ox, size * 0.1);
    const kx = leg.ox + Math.sin(leg.ang) * size * 0.24;
    const ky = size * 0.36;
    ctx.lineTo(kx, ky);
    ctx.lineTo(kx + Math.sin(leg.ang * 0.65 - 0.15) * size * 0.2, size * 0.62);
    ctx.stroke();
  }

  // Muscular barrel torso
  ctx.beginPath();
  ctx.ellipse(0, size * 0.05, size * 0.44, size * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arched neck & head
  ctx.beginPath();
  ctx.moveTo(size * 0.24, -size * 0.05);
  ctx.lineTo(size * 0.48, -size * 0.42);
  ctx.lineTo(size * 0.56, -size * 0.34);
  ctx.lineTo(size * 0.38, size * 0.12);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(size * 0.58, -size * 0.36, size * 0.16, size * 0.08, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Mane
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(size * 0.26, -size * 0.08);
  ctx.lineTo(size * 0.46, -size * 0.42);
  ctx.stroke();

  ctx.restore();
}

function drawCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  size: number,
  walkPhase: number,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);

  const furColors = ['#18181B', '#EA580C', '#475569'];
  const fur = furColors[variant % furColors.length];
  ctx.fillStyle = fur;
  ctx.strokeStyle = fur;
  ctx.lineCap = 'round';

  ctx.lineWidth = Math.max(1.5, size * 0.08);
  const tailSway = Math.sin(walkPhase * 0.8) * size * 0.16;
  ctx.beginPath();
  ctx.moveTo(-size * 0.3, -size * 0.02);
  ctx.bezierCurveTo(-size * 0.55, -size * 0.18, -size * 0.52, -size * 0.48 + tailSway, -size * 0.36, -size * 0.54 + tailSway);
  ctx.stroke();

  ctx.lineWidth = Math.max(1.5, size * 0.085);
  const a1 = Math.sin(walkPhase) * size * 0.14;
  const a2 = Math.sin(walkPhase + Math.PI) * size * 0.14;
  ctx.beginPath();
  ctx.moveTo(size * 0.2, size * 0.08);
  ctx.lineTo(size * 0.2 + a1, size * 0.34);
  ctx.moveTo(size * 0.12, size * 0.08);
  ctx.lineTo(size * 0.12 + a2, size * 0.34);
  ctx.moveTo(-size * 0.18, size * 0.08);
  ctx.lineTo(-size * 0.18 - a1, size * 0.34);
  ctx.moveTo(-size * 0.26, size * 0.08);
  ctx.lineTo(-size * 0.26 - a2, size * 0.34);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.32, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  const headX = size * 0.32;
  const headY = -size * 0.16 + Math.sin(walkPhase * 2) * size * 0.02;
  ctx.beginPath();
  ctx.arc(headX, headY, size * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(headX - size * 0.1, headY - size * 0.08);
  ctx.lineTo(headX - size * 0.12, headY - size * 0.26);
  ctx.lineTo(headX - size * 0.01, headY - size * 0.13);
  ctx.moveTo(headX + size * 0.02, headY - size * 0.13);
  ctx.lineTo(headX + size * 0.11, headY - size * 0.26);
  ctx.lineTo(headX + size * 0.12, headY - size * 0.07);
  ctx.fill();

  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(headX + size * 0.06, headY - size * 0.02, Math.max(1.2, size * 0.026), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDolphin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  dirX: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (dirX < 0) ctx.scale(-1, 1);

  const grad = ctx.createLinearGradient(0, -size * 0.25, 0, size * 0.25);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.65, '#64748B');
  grad.addColorStop(1, '#CBD5E1');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(size * 0.62, size * 0.04);
  ctx.quadraticCurveTo(size * 0.25, -size * 0.24, -size * 0.45, -size * 0.04);
  ctx.lineTo(-size * 0.68, -size * 0.2);
  ctx.lineTo(-size * 0.58, 0);
  ctx.lineTo(-size * 0.72, size * 0.16);
  ctx.lineTo(-size * 0.45, size * 0.06);
  ctx.quadraticCurveTo(size * 0.18, size * 0.18, size * 0.62, size * 0.04);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.05, -size * 0.12);
  ctx.quadraticCurveTo(-size * 0.08, -size * 0.34, -size * 0.18, -size * 0.32);
  ctx.quadraticCurveTo(-size * 0.08, -size * 0.18, -size * 0.14, -size * 0.11);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawDragonfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  wingBuzz: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);

  const spread = 0.55 + Math.abs(Math.sin(wingBuzz)) * 0.45;
  ctx.fillStyle = 'rgba(186, 230, 253, 0.48)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = Math.max(0.8, size * 0.025);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * spread, 1);
    ctx.beginPath();
    ctx.ellipse(size * 0.48, -size * 0.16, size * 0.5, size * 0.1, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(size * 0.42, size * 0.02, size * 0.44, size * 0.09, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const bodyGrad = ctx.createLinearGradient(0, -size * 0.35, 0, size * 0.65);
  bodyGrad.addColorStop(0, '#0D9488');
  bodyGrad.addColorStop(0.5, '#06B6D4');
  bodyGrad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.16, size * 0.08, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, size * 0.28, size * 0.04, size * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawLiveAnimalEffects(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  effects: VideoEffectsConfig,
  energy: number
) {
  if (effects.liveAnimal === 'none' || effects.animalCount <= 0) return;

  const count = Math.min(12, Math.max(1, Math.round(effects.animalCount)));
  const scaleFactor = (effects.animalScale || 100) / 100;
  const speedFactor = (effects.animalSpeed || 100) / 100;
  const baseUnit = Math.min(width, height);
  const t = timeSec * speedFactor;
  const beatBoost = 1 + (effects.beatPulse / 100) * energy * 0.22;
  const forcedDir =
    effects.animalDirection === 'right' ? 1 : effects.animalDirection === 'left' ? -1 : 0;

  ctx.save();

  for (let i = 0; i < count; i++) {
    const seedX = hashFloat(i * 17 + 1);
    const seedY = hashFloat(i * 17 + 2);
    const seedV = 0.72 + hashFloat(i * 17 + 3) * 0.56;
    const phase = hashFloat(i * 17 + 4) * Math.PI * 2;
    const size = baseUnit * 0.042 * scaleFactor * (0.8 + seedV * 0.35) * beatBoost;
    const dir = forcedDir !== 0 ? forcedDir : i % 2 === 0 ? 1 : -1;

    if (effects.liveAnimal === 'butterflies') {
      const spanX = width + size * 4;
      const rawX = (seedX * spanX + dir * t * (width * 0.085) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 2;
      const yBase = height * (0.18 + seedY * 0.58);
      const y = yBase + Math.sin(t * 1.9 * seedV + phase) * (height * 0.065);
      const dy = Math.cos(t * 1.9 * seedV + phase) * 0.35;
      const angle = Math.atan2(dy, dir);
      const flap = Math.sin(timeSec * 12 * speedFactor + phase);
      drawButterfly(ctx, x, y, angle, size, flap, i);
    } else if (effects.liveAnimal === 'birds') {
      const spanX = width + size * 6;
      const birdDir = forcedDir !== 0 ? forcedDir : i % 3 === 0 ? -1 : 1;
      const rawX = (seedX * spanX + birdDir * t * (width * 0.11) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 3;
      const y = height * (0.1 + seedY * 0.34) + Math.sin(t * 0.9 + phase) * (height * 0.025);
      const flapPhase = timeSec * 7.5 * speedFactor * seedV + phase;
      drawBird(ctx, x, y, birdDir, size * 0.95, flapPhase, 0.68 + seedY * 0.25);
    } else if (effects.liveAnimal === 'fireflies') {
      const x =
        (((seedX + Math.sin(t * 0.45 * seedV + phase) * 0.12 + t * 0.018 * dir) % 1 + 1) % 1) *
        width;
      const y =
        (((seedY + Math.cos(t * 0.52 * seedV + phase) * 0.11 - t * 0.012) % 1 + 1) % 1) *
        height;
      const pulse = (Math.sin(timeSec * 2.8 * speedFactor + phase) + 1) * 0.5;
      drawFirefly(ctx, x, y, size * 0.34, pulse, timeSec * 18 + i);
    } else if (effects.liveAnimal === 'koi-fish') {
      const spanX = width + size * 6;
      const rawX = (seedX * spanX + dir * t * (width * 0.075) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 3;
      const yBase = height * (0.25 + seedY * 0.58);
      const y = yBase + Math.sin(t * 1.2 * seedV + phase) * (height * 0.07);
      const dy = Math.cos(t * 1.2 * seedV + phase) * 0.45;
      const angle = Math.atan2(dy, dir);
      drawKoiFish(ctx, x, y, angle, size * 1.15, timeSec * 6.5 * speedFactor + phase, i);
    } else if (effects.liveAnimal === 'deer') {
      const spanX = width + size * 6;
      const rawX = (seedX * spanX + dir * t * (width * 0.105) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 3;
      const y = height * (0.72 + seedY * 0.14);
      drawDeer(ctx, x, y, dir, size * 1.25, timeSec * 7.5 * speedFactor + phase, i % 2 === 0);
    } else if (effects.liveAnimal === 'dogs') {
      const spanX = width + size * 5;
      const rawX = (seedX * spanX + dir * t * (width * 0.095) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 2.5;
      const y = height * (0.78 + seedY * 0.11);
      drawDog(ctx, x, y, dir, size * 1.2, timeSec * 7.8 * speedFactor + phase, i);
    } else if (effects.liveAnimal === 'horses') {
      const spanX = width + size * 7;
      const rawX = (seedX * spanX + dir * t * (width * 0.13) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 3.5;
      const y = height * (0.7 + seedY * 0.14);
      drawHorse(ctx, x, y, dir, size * 1.45, timeSec * 8.5 * speedFactor + phase, i);
    } else if (effects.liveAnimal === 'cats') {
      const spanX = width + size * 5;
      const rawX = (seedX * spanX + dir * t * (width * 0.08) * seedV) % spanX;
      const x = ((rawX + spanX) % spanX) - size * 2.5;
      const y = height * (0.8 + seedY * 0.1);
      drawCat(ctx, x, y, dir, size * 1.1, timeSec * 6.5 * speedFactor + phase, i);
    } else if (effects.liveAnimal === 'dolphins') {
      const spanX = width + size * 6;
      const cycle = ((t * 0.24 * seedV + seedX) % 1 + 1) % 1;
      const x = dir > 0 ? cycle * spanX - size * 3 : width + size * 3 - cycle * spanX;
      const arc = Math.sin(cycle * Math.PI);
      const y = height * 0.94 - arc * (height * (0.28 + seedY * 0.16));
      const slope = -Math.cos(cycle * Math.PI) * 0.95;
      const angle = dir > 0 ? slope : -slope;
      drawDolphin(ctx, x, y, angle, size * 1.2, dir);
    } else if (effects.liveAnimal === 'dragonflies') {
      const hoverBoost = Math.sin(t * 2.2 + phase) > 0.3 ? 0.2 : 1.0;
      const x =
        (((seedX + Math.sin(t * 1.3 * seedV + phase) * 0.16 + dir * t * 0.06 * hoverBoost) % 1 + 1) % 1) *
        width;
      const y =
        height * (0.18 + seedY * 0.56) +
        Math.cos(t * 2.1 * seedV + phase) * (height * 0.05);
      const dx = Math.cos(t * 1.3 * seedV + phase) * 0.5 + 0.3 * dir;
      const dy = -Math.sin(t * 2.1 * seedV + phase) * 0.35;
      drawDragonfly(ctx, x, y, Math.atan2(dy, dx), size * 0.95, timeSec * 24 * speedFactor + phase);
    }
  }

  ctx.restore();
}
