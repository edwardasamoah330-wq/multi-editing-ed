import { LiveHumanType, VideoEffectsConfig } from '../types/studio';

function hashFloat(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawWalkingHuman(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  scale: number,
  stridePhase: number,
  mode: LiveHumanType,
  variant: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (dirX < 0) ctx.scale(-1, 1);

  const isRunner = mode === 'runner';
  const isHiker = mode === 'hiker';

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, scale * 0.56, scale * 0.24, scale * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.abs(Math.sin(stridePhase)) * scale * (isRunner ? 0.065 : 0.032);
  const lean = isRunner ? 0.2 : isHiker ? 0.08 : 0.04;
  ctx.translate(0, -bob);

  const coats = ['#0F172A', '#1E293B', '#334155', '#7C2D12'];
  const coatColor = variant % 2 === 0 ? coats[variant % coats.length] : '#1E293B';
  const pantsColor = '#090D16';
  const skinColor = '#F1C27D';

  const hipX = 0;
  const hipY = scale * 0.06;
  const shoulderX = Math.sin(lean) * scale * 0.34;
  const shoulderY = hipY - Math.cos(lean) * scale * 0.34;

  const legSwing = isRunner ? 0.72 : 0.48;
  const armSwing = isRunner ? 0.85 : 0.45;

  const drawLimb = (
    sx: number,
    sy: number,
    upperLen: number,
    lowerLen: number,
    ang1: number,
    kneeBend: number,
    color: string,
    width: number,
    footDir = 1
  ) => {
    const jx = sx + Math.sin(ang1) * upperLen;
    const jy = sy + Math.cos(ang1) * upperLen;
    const ang2 = ang1 - kneeBend;
    const fx = jx + Math.sin(ang2) * lowerLen;
    const fy = jy + Math.cos(ang2) * lowerLen;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(jx, jy);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    if (footDir !== 0) {
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + footDir * scale * 0.08, fy + scale * 0.015);
      ctx.stroke();
    }
    return { fx, fy };
  };

  // Back arm
  const backArmAng = -Math.sin(stridePhase) * armSwing;
  drawLimb(
    shoulderX,
    shoulderY,
    scale * 0.16,
    scale * 0.15,
    backArmAng,
    -0.35,
    'rgba(15, 23, 42, 0.82)',
    Math.max(2, scale * 0.065),
    0
  );

  // Back leg
  const legA = Math.sin(stridePhase) * legSwing;
  const kneeA = Math.max(0.08, Math.sin(stridePhase + 0.8) * (isRunner ? 0.9 : 0.45));
  drawLimb(
    hipX,
    hipY,
    scale * 0.25,
    scale * 0.24,
    legA,
    kneeA,
    '#020617',
    Math.max(2.5, scale * 0.08),
    1
  );

  // Hiker backpack behind torso
  if (isHiker) {
    ctx.fillStyle = '#B45309';
    ctx.save();
    ctx.translate(shoulderX - scale * 0.08, shoulderY + scale * 0.14);
    ctx.rotate(lean);
    ctx.beginPath();
    ctx.roundRect(-scale * 0.1, -scale * 0.14, scale * 0.14, scale * 0.28, scale * 0.04);
    ctx.fill();
    ctx.restore();
  }

  // Torso jacket
  ctx.strokeStyle = coatColor;
  ctx.lineWidth = Math.max(3, scale * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Front leg
  const legB = Math.sin(stridePhase + Math.PI) * legSwing;
  const kneeB = Math.max(0.08, Math.sin(stridePhase + Math.PI + 0.8) * (isRunner ? 0.9 : 0.45));
  drawLimb(
    hipX,
    hipY,
    scale * 0.25,
    scale * 0.24,
    legB,
    kneeB,
    pantsColor,
    Math.max(2.5, scale * 0.082),
    1
  );

  // Head & hair
  const headX = shoulderX + Math.sin(lean) * scale * 0.14;
  const headY = shoulderY - scale * 0.13;
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(headX, headY, scale * 0.082, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(headX - scale * 0.01, headY - scale * 0.02, scale * 0.084, Math.PI * 0.95, Math.PI * 2.1);
  ctx.fill();

  // Front arm
  const frontArmAng = Math.sin(stridePhase) * armSwing;
  const handPos = drawLimb(
    shoulderX,
    shoulderY + scale * 0.02,
    scale * 0.16,
    scale * 0.15,
    frontArmAng,
    -0.42,
    coatColor,
    Math.max(2, scale * 0.07),
    0
  );

  // Trekking pole for hiker
  if (isHiker) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = Math.max(1.2, scale * 0.02);
    ctx.beginPath();
    ctx.moveTo(handPos.fx, handPos.fy);
    ctx.lineTo(handPos.fx + scale * 0.1, scale * 0.56);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawLiveHumanEffects(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  effects: VideoEffectsConfig,
  energy: number
) {
  if (effects.liveHuman === 'none' || effects.humanCount <= 0) return;

  const count = Math.min(6, Math.max(1, Math.round(effects.humanCount)));
  const scaleFactor = (effects.humanScale || 100) / 100;
  const speedFactor = (effects.humanSpeed || 100) / 100;
  const dir = effects.humanDirection === 'left' ? -1 : 1;
  const baseUnit = Math.min(width, height);
  const beatBoost = 1 + (effects.beatPulse / 100) * energy * 0.12;
  const isRunner = effects.liveHuman === 'runner';
  const walkFreq = (isRunner ? 10.5 : 6.2) * speedFactor;
  const travelRate = (isRunner ? 0.16 : 0.085) * speedFactor;

  ctx.save();

  for (let i = 0; i < count; i++) {
    const seedX = hashFloat(i * 23 + 5);
    const seedY = hashFloat(i * 23 + 9);
    const scale = baseUnit * 0.24 * scaleFactor * (0.88 + seedY * 0.2) * beatBoost;
    const spanX = width + scale * 2.2;
    const rawX = (seedX * spanX + dir * timeSec * width * travelRate) % spanX;
    const x = ((rawX + spanX) % spanX) - scale * 1.1;
    const y = height * (0.72 + seedY * 0.12);
    const phase = timeSec * walkFreq + i * 1.7;

    drawWalkingHuman(ctx, x, y, dir, scale, phase, effects.liveHuman, i);

    if (effects.liveHuman === 'couple-walk') {
      drawWalkingHuman(
        ctx,
        x - dir * scale * 0.34,
        y - scale * 0.02,
        dir,
        scale * 0.94,
        phase + 0.65,
        'person-walk',
        i + 1
      );
    }
  }

  ctx.restore();
}
