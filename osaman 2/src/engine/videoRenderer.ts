import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  AspectRatio,
  ColorGrade,
  ExportedVideo,
  MotionPreset,
  PhotoAsset,
  SongTrack,
  VideoEffectsConfig,
  VideoProjectSettings,
} from '../types/studio';
import { renderAmbientAudioPCM, sampleSongEnergy } from './audioSynth';
import { drawLiveAnimalEffects } from './animalEffects';
import { drawLiveHumanEffects } from './humanEffects';

export type VisualMediaElement = HTMLImageElement | HTMLVideoElement;

export function getExportDimensions(
  aspectRatio: AspectRatio,
  quality: '720p' | '1080p'
): { width: number; height: number } {
  const high = quality === '1080p';
  switch (aspectRatio) {
    case '9:16':
      return high ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
    case '1:1':
      return high ? { width: 1080, height: 1080 } : { width: 720, height: 720 };
    case '4:5':
      return high ? { width: 1080, height: 1350 } : { width: 720, height: 900 };
    case '16:9':
    default:
      return high ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
  }
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode photo asset.'));
    img.src = src;
  });
}

export async function loadMediaElement(asset: PhotoAsset): Promise<VisualMediaElement> {
  if (asset.kind === 'video') {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.loop = true;
      video.preload = 'auto';
      video.onloadeddata = () => resolve(video);
      video.onerror = () => reject(new Error(`Could not decode video "${asset.name}".`));
      video.src = asset.dataUrl;
    });
  }
  return loadImageElement(asset.dataUrl);
}

async function seekVideoElement(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const wrapped = ((targetSec % dur) + dur) % dur;
  if (Math.abs(video.currentTime - wrapped) < 0.015) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done, { once: true });
    video.currentTime = wrapped;
    setTimeout(done, 180);
  });
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function buildFilterString(
  grade: ColorGrade,
  intensity: number,
  effects: VideoEffectsConfig
): string {
  const f = intensity / 100;
  const parts: string[] = [];

  // Grade LUT base
  switch (grade) {
    case 'cinema-teal':
      parts.push(`contrast(${1 + 0.14 * f})`, `saturate(${1 + 0.12 * f})`, `brightness(${1 - 0.04 * f})`);
      break;
    case 'golden-hour':
      parts.push(`sepia(${0.28 * f})`, `saturate(${1 + 0.28 * f})`, `contrast(${1 + 0.08 * f})`, `brightness(${1 + 0.04 * f})`);
      break;
    case 'noir-film':
      parts.push(`grayscale(${0.95 * f})`, `contrast(${1 + 0.35 * f})`, `brightness(${1 - 0.05 * f})`);
      break;
    case 'dusk-amber':
      parts.push(`sepia(${0.2 * f})`, `hue-rotate(${-12 * f}deg)`, `contrast(${1 + 0.16 * f})`, `saturate(${1 + 0.18 * f})`);
      break;
    case 'mist-fade':
      parts.push(`contrast(${1 - 0.14 * f})`, `brightness(${1 + 0.08 * f})`, `saturate(${1 - 0.2 * f})`);
      break;
    case 'vivid':
      parts.push(`saturate(${1 + 0.48 * f})`, `contrast(${1 + 0.12 * f})`);
      break;
    case 'natural':
    default:
      break;
  }

  // Video Editor live color adjustments
  if (effects.brightness !== 0) {
    parts.push(`brightness(${Math.max(0.2, 1 + effects.brightness / 100)})`);
  }
  if (effects.contrast !== 0) {
    parts.push(`contrast(${Math.max(0.2, 1 + effects.contrast / 100)})`);
  }
  if (effects.saturation !== 0) {
    parts.push(`saturate(${Math.max(0, 1 + effects.saturation / 80)})`);
  }
  if (effects.warmth > 0) {
    parts.push(`sepia(${(effects.warmth / 100) * 0.55})`);
  } else if (effects.warmth < 0) {
    parts.push(`hue-rotate(${(effects.warmth / 50) * 18}deg)`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

function computeMotionTransform(
  motion: MotionPreset,
  progress: number,
  timeSec: number,
  intensityPct: number,
  effects: VideoEffectsConfig,
  energy: number
): { scale: number; tx: number; ty: number; rot: number } {
  const k = intensityPct / 100;
  const e = easeInOutSine(progress);
  const speedTime = timeSec * (effects.editorSpeed || 1);
  const beatBoost = (effects.beatPulse / 100) * energy * 0.09;
  const editorZoom = effects.editorZoom || 1;
  const editorRot = ((effects.editorRotation || 0) * Math.PI) / 180;

  let base = { scale: 1, tx: 0, ty: 0, rot: 0 };

  switch (motion) {
    case 'ken-burns-in':
      base = {
        scale: 1 + 0.24 * k * e,
        tx: (e - 0.5) * 0.05 * k,
        ty: (e - 0.5) * -0.03 * k,
        rot: 0,
      };
      break;
    case 'ken-burns-out':
      base = {
        scale: 1 + 0.24 * k * (1 - e),
        tx: (0.5 - e) * 0.05 * k,
        ty: (0.5 - e) * 0.025 * k,
        rot: 0,
      };
      break;
    case 'pan-left':
      base = {
        scale: 1 + 0.16 * k,
        tx: (0.5 - e) * 0.14 * k,
        ty: 0,
        rot: 0,
      };
      break;
    case 'pan-right':
      base = {
        scale: 1 + 0.16 * k,
        tx: (e - 0.5) * 0.14 * k,
        ty: 0,
        rot: 0,
      };
      break;
    case 'drift-float':
      base = {
        scale: 1 + 0.12 * k + Math.sin(speedTime * 0.7) * 0.025 * k,
        tx: Math.sin(speedTime * 0.55) * 0.035 * k,
        ty: Math.cos(speedTime * 0.45) * 0.028 * k,
        rot: Math.sin(speedTime * 0.35) * 0.015 * k,
      };
      break;
    case 'handheld':
      base = {
        scale: 1 + 0.1 * k,
        tx: (Math.sin(speedTime * 3.1) * 0.012 + Math.cos(speedTime * 5.7) * 0.007) * k,
        ty: (Math.cos(speedTime * 2.7) * 0.012 + Math.sin(speedTime * 6.3) * 0.006) * k,
        rot: Math.sin(speedTime * 2.3) * 0.014 * k,
      };
      break;
    case 'zoom-pulse': {
      const pulse = Math.pow((Math.sin(speedTime * Math.PI * 1.2) + 1) * 0.5, 2);
      base = {
        scale: 1 + 0.06 * k + pulse * 0.1 * k,
        tx: 0,
        ty: 0,
        rot: 0,
      };
      break;
    }
    case 'cinematic-tilt':
      base = {
        scale: 1 + 0.18 * k,
        tx: 0,
        ty: (0.5 - e) * 0.1 * k,
        rot: (e - 0.5) * 0.04 * k,
      };
      break;
  }

  return {
    scale: base.scale * editorZoom + beatBoost,
    tx: base.tx,
    ty: base.ty,
    rot: base.rot + editorRot,
  };
}

function getMediaDimensions(el: VisualMediaElement, fallbackW: number, fallbackH: number) {
  if (el instanceof HTMLVideoElement) {
    return { iw: el.videoWidth || fallbackW, ih: el.videoHeight || fallbackH };
  }
  return { iw: el.naturalWidth || fallbackW, ih: el.naturalHeight || fallbackH };
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  el: VisualMediaElement,
  width: number,
  height: number,
  scale: number,
  tx: number,
  ty: number,
  rot: number,
  flipX: boolean,
  alpha = 1
) {
  if (el instanceof HTMLVideoElement && el.readyState < 2) return;
  const { iw, ih } = getMediaDimensions(el, width, height);
  const baseScale = Math.max(width / iw, height / ih);
  const drawW = iw * baseScale * scale;
  const drawH = ih * baseScale * scale;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(width / 2 + tx * width, height / 2 + ty * height);
  if (rot !== 0) ctx.rotate(rot);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(el, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function hashFloat(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

let mosaicScratchCanvas: HTMLCanvasElement | null = null;

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  durationSec: number,
  mediaList: VisualMediaElement[],
  effects: VideoEffectsConfig,
  songTrack: SongTrack | null = null
) {
  ctx.save();
  ctx.fillStyle = '#07080C';
  ctx.fillRect(0, 0, width, height);

  if (mediaList.length === 0) {
    ctx.restore();
    return;
  }

  const safeDur = Math.max(0.1, durationSec);
  const globalProgress = Math.min(1, Math.max(0, timeSec / safeDur));
  const energy = sampleSongEnergy(timeSec, effects.ambientAudio, songTrack);

  // Determine active clip index & transition blend
  const count = mediaList.length;
  const segDur = safeDur / count;
  const rawIdx = Math.min(count - 1, Math.floor(timeSec / segDur));
  const localTime = timeSec - rawIdx * segDur;
  const localProgress = Math.min(1, Math.max(0, localTime / segDur));
  const transDur = count > 1 ? Math.min(0.85, segDur * 0.28) : 0;

  ctx.save();
  const filterStr = buildFilterString(effects.colorGrade, effects.gradeIntensity, effects);
  if (filterStr !== 'none') {
    ctx.filter = filterStr;
  }

  const motion = computeMotionTransform(
    effects.motion,
    count === 1 ? globalProgress : localProgress,
    timeSec,
    effects.motionIntensity,
    effects,
    energy
  );

  if (rawIdx > 0 && localTime < transDur && transDur > 0) {
    const tBlend = easeInOutSine(localTime / transDur);
    const prevEl = mediaList[rawIdx - 1];
    const currEl = mediaList[rawIdx];
    const prevMotion = computeMotionTransform(
      effects.motion,
      1,
      timeSec,
      effects.motionIntensity,
      effects,
      energy
    );

    if (effects.transition === 'dip-black') {
      if (tBlend < 0.5) {
        drawCoverMedia(ctx, prevEl, width, height, prevMotion.scale, prevMotion.tx, prevMotion.ty, prevMotion.rot, effects.editorFlipX, 1 - tBlend * 2);
      } else {
        drawCoverMedia(ctx, currEl, width, height, motion.scale, motion.tx, motion.ty, motion.rot, effects.editorFlipX, (tBlend - 0.5) * 2);
      }
    } else if (effects.transition === 'slide') {
      drawCoverMedia(ctx, prevEl, width, height, prevMotion.scale, prevMotion.tx - tBlend, prevMotion.ty, prevMotion.rot, effects.editorFlipX, 1);
      drawCoverMedia(ctx, currEl, width, height, motion.scale, motion.tx + (1 - tBlend), motion.ty, motion.rot, effects.editorFlipX, 1);
    } else if (effects.transition === 'flash') {
      const active = tBlend < 0.5 ? prevEl : currEl;
      const m = tBlend < 0.5 ? prevMotion : motion;
      drawCoverMedia(ctx, active, width, height, m.scale, m.tx, m.ty, m.rot, effects.editorFlipX, 1);
      ctx.save();
      ctx.filter = 'none';
      const flashAlpha = Math.sin(tBlend * Math.PI) * 0.85;
      ctx.fillStyle = `rgba(255, 245, 225, ${flashAlpha})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      drawCoverMedia(ctx, prevEl, width, height, prevMotion.scale, prevMotion.tx, prevMotion.ty, prevMotion.rot, effects.editorFlipX, 1 - tBlend);
      drawCoverMedia(ctx, currEl, width, height, motion.scale, motion.tx, motion.ty, motion.rot, effects.editorFlipX, tBlend);
    }
  } else {
    drawCoverMedia(ctx, mediaList[rawIdx], width, height, motion.scale, motion.tx, motion.ty, motion.rot, effects.editorFlipX, 1);
  }
  ctx.restore();

  // Live Mirror Kaleidoscope Symmetry Effect
  if (effects.mirrorKaleidoscope) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(ctx.canvas, 0, 0, width / 2, height, 0, 0, width / 2, height);
    ctx.restore();
  }

  // Live Pixel Mosaic Effect
  if (effects.pixelMosaic > 0) {
    const block = Math.max(2, Math.round((effects.pixelMosaic / 100) * Math.min(width, height) * 0.055));
    const sw = Math.max(8, Math.floor(width / block));
    const sh = Math.max(8, Math.floor(height / block));
    if (!mosaicScratchCanvas) mosaicScratchCanvas = document.createElement('canvas');
    if (mosaicScratchCanvas.width !== sw || mosaicScratchCanvas.height !== sh) {
      mosaicScratchCanvas.width = sw;
      mosaicScratchCanvas.height = sh;
    }
    const sctx = mosaicScratchCanvas.getContext('2d');
    if (sctx) {
      sctx.drawImage(ctx.canvas, 0, 0, sw, sh);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mosaicScratchCanvas, 0, 0, sw, sh, 0, 0, width, height);
      ctx.restore();
    }
  }

  // Live Glitch Slice Effect
  if (effects.glitchPulse > 0) {
    const k = effects.glitchPulse / 100;
    const bucket = Math.floor(timeSec * 14);
    const activePulse = hashFloat(bucket * 13) < 0.45 + k * 0.4;
    if (activePulse) {
      const sliceCount = 3 + Math.floor(k * 7);
      for (let i = 0; i < sliceCount; i++) {
        const sy = Math.floor(hashFloat(bucket * 29 + i * 3) * height);
        const sh = Math.max(6, Math.floor((0.02 + hashFloat(bucket * 31 + i) * 0.08) * height));
        const dx = (hashFloat(bucket * 37 + i * 5) - 0.5) * width * 0.14 * k;
        ctx.drawImage(ctx.canvas, 0, sy, width, sh, dx, sy, width, sh);
      }
      ctx.save();
      ctx.fillStyle = `rgba(56, 189, 248, ${0.08 * k})`;
      ctx.fillRect(0, hashFloat(bucket * 41) * height, width, 4 + k * 8);
      ctx.restore();
    }
  }

  // Live Anaglyph 3D Stereo Split
  if (effects.anaglyph3D > 0) {
    const offset = (effects.anaglyph3D / 100) * width * 0.014;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.32;
    ctx.drawImage(ctx.canvas, offset, 0);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Color tint grading overlay
  if (effects.colorGrade === 'cinema-teal' && effects.gradeIntensity > 0) {
    const a = (effects.gradeIntensity / 100) * 0.16;
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(14, 116, 144, ${a})`);
    grad.addColorStop(1, `rgba(217, 119, 6, ${a * 0.9})`);
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effects.colorGrade === 'dusk-amber' && effects.gradeIntensity > 0) {
    const a = (effects.gradeIntensity / 100) * 0.22;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = `rgba(180, 83, 9, ${a})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Animated Color Video Effects
  if (effects.colorEffect !== 'none' && effects.colorEffectIntensity > 0) {
    const ceAlpha = (effects.colorEffectIntensity / 100) * (0.42 + energy * 0.16);
    ctx.save();
    if (effects.colorEffect === 'rainbow-pulse') {
      const hue = (timeSec * 48) % 360;
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, `hsla(${hue}, 88%, 55%, ${ceAlpha * 0.52})`);
      g.addColorStop(0.5, `hsla(${(hue + 110) % 360}, 88%, 55%, ${ceAlpha * 0.48})`);
      g.addColorStop(1, `hsla(${(hue + 220) % 360}, 88%, 55%, ${ceAlpha * 0.52})`);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    } else if (effects.colorEffect === 'warm-sunset') {
      const shift = Math.sin(timeSec * 0.9) * 0.15;
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, `rgba(251, 146, 60, ${ceAlpha * (0.45 + shift)})`);
      g.addColorStop(0.55, `rgba(244, 63, 94, ${ceAlpha * 0.35})`);
      g.addColorStop(1, `rgba(124, 45, 18, ${ceAlpha * 0.42})`);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    } else if (effects.colorEffect === 'cool-ocean') {
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, `rgba(14, 165, 233, ${ceAlpha * 0.45})`);
      g.addColorStop(1, `rgba(30, 58, 138, ${ceAlpha * 0.55})`);
      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    } else if (effects.colorEffect === 'neon-duotone') {
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, `rgba(6, 182, 212, ${ceAlpha * 0.55})`);
      g.addColorStop(1, `rgba(217, 70, 239, ${ceAlpha * 0.55})`);
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    } else if (effects.colorEffect === 'prism-aura') {
      const px = width * (0.5 + Math.cos(timeSec * 0.8) * 0.25);
      const py = height * (0.5 + Math.sin(timeSec * 0.7) * 0.2);
      const r = Math.max(width, height) * 0.75;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      const h = (timeSec * 36) % 360;
      g.addColorStop(0, `hsla(${h}, 90%, 62%, ${ceAlpha * 0.45})`);
      g.addColorStop(0.5, `hsla(${(h + 90) % 360}, 85%, 58%, ${ceAlpha * 0.3})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    } else if (effects.colorEffect === 'golden-glow') {
      const pulse = 0.7 + 0.3 * Math.sin(timeSec * 2.2);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = `rgba(245, 158, 11, ${ceAlpha * 0.55 * pulse})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Bloom / Halation glow (+ subtle beat pulse flash)
  const effectiveBloom = Math.min(100, effects.bloomGlow + (effects.beatPulse * energy * 0.45));
  if (effectiveBloom > 0) {
    const bloomAlpha = (effectiveBloom / 100) * 0.28;
    const cx = width * (0.5 + Math.sin(timeSec * 0.3) * 0.12);
    const cy = height * 0.42;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.65);
    g.addColorStop(0, `rgba(255, 232, 196, ${bloomAlpha})`);
    g.addColorStop(1, 'rgba(255, 232, 196, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Light Leak effect
  if (effects.lightLeak > 0) {
    const leakStrength = (effects.lightLeak / 100) * (0.45 + 0.35 * Math.sin(timeSec * 1.1));
    const lx = width * (0.15 + ((Math.sin(timeSec * 0.42) + 1) * 0.35));
    const ly = height * (0.2 + ((Math.cos(timeSec * 0.33) + 1) * 0.25));
    const r = Math.max(width, height) * 0.55;
    const leakGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
    leakGrad.addColorStop(0, `rgba(251, 146, 60, ${leakStrength * 0.72})`);
    leakGrad.addColorStop(0.45, `rgba(239, 68, 68, ${leakStrength * 0.32})`);
    leakGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = leakGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Atmospheric Particles
  if (effects.particles !== 'none' && effects.particleDensity > 0) {
    const pCount = Math.round((effects.particleDensity / 100) * 70);
    ctx.save();
    for (let i = 0; i < pCount; i++) {
      const sx = hashFloat(i * 3 + 1);
      const sy = hashFloat(i * 3 + 2);
      const sp = 0.4 + hashFloat(i * 3 + 3) * 1.1;

      if (effects.particles === 'dust' || effects.particles === 'bokeh') {
        const px = ((sx + Math.sin(timeSec * 0.4 * sp + i) * 0.06 + timeSec * 0.015 * sp) % 1 + 1) % 1 * width;
        const py = ((sy - timeSec * 0.02 * sp + Math.cos(timeSec * 0.35 + i) * 0.04) % 1 + 1) % 1 * height;
        const rad = effects.particles === 'bokeh'
          ? (8 + hashFloat(i * 7) * 24) * (width / 1280)
          : (1.5 + hashFloat(i * 7) * 2.8) * (width / 1280);
        ctx.fillStyle = effects.particles === 'bokeh'
          ? `rgba(253, 224, 171, ${0.08 + hashFloat(i * 5) * 0.12})`
          : `rgba(255, 248, 230, ${0.25 + hashFloat(i * 5) * 0.45})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (effects.particles === 'rain') {
        const px = ((sx - timeSec * 0.18 * sp) % 1 + 1) % 1 * width;
        const py = ((sy + timeSec * 1.45 * sp) % 1 + 1) % 1 * height;
        const len = (18 + hashFloat(i * 11) * 26) * (height / 720);
        ctx.strokeStyle = `rgba(203, 213, 225, ${0.18 + hashFloat(i * 5) * 0.25})`;
        ctx.lineWidth = Math.max(1, width / 900);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - len * 0.16, py + len);
        ctx.stroke();
      } else if (effects.particles === 'snow') {
        const px = ((sx + Math.sin(timeSec * 1.1 + i) * 0.03) % 1 + 1) % 1 * width;
        const py = ((sy + timeSec * 0.14 * sp) % 1 + 1) % 1 * height;
        const rad = (2 + hashFloat(i * 7) * 3.5) * (width / 1280);
        ctx.fillStyle = `rgba(248, 250, 252, ${0.4 + hashFloat(i * 5) * 0.45})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (effects.particles === 'embers') {
        const px = ((sx + Math.sin(timeSec * 1.8 + i) * 0.04) % 1 + 1) % 1 * width;
        const py = ((sy - timeSec * 0.22 * sp) % 1 + 1) % 1 * height;
        const rad = (1.8 + hashFloat(i * 7) * 3) * (width / 1280);
        ctx.fillStyle = `rgba(251, 146, 60, ${0.45 + hashFloat(i * 5) * 0.45})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (effects.particles === 'starlight') {
        const px = sx * width;
        const py = sy * height * 0.72;
        const twinkle = (Math.sin(timeSec * 3.2 * sp + i * 2) + 1) * 0.5;
        const rad = (1.2 + twinkle * 2.4) * (width / 1280);
        ctx.fillStyle = `rgba(255, 250, 235, ${0.15 + twinkle * 0.75})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (effects.particles === 'confetti') {
        const px = ((sx + Math.sin(timeSec * 2 + i) * 0.05) % 1 + 1) % 1 * width;
        const py = ((sy + timeSec * 0.25 * sp) % 1 + 1) % 1 * height;
        const hue = Math.floor(hashFloat(i * 19) * 360);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(timeSec * 2.5 * sp + i);
        ctx.fillStyle = `hsla(${hue}, 85%, 64%, 0.78)`;
        const s = 5 * (width / 1280);
        ctx.fillRect(-s, -s * 0.45, s * 2, s * 0.9);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Live Animated Animals & Walking Humans
  drawLiveAnimalEffects(ctx, width, height, timeSec, effects, energy);
  drawLiveHumanEffects(ctx, width, height, timeSec, effects, energy);

  // Chromatic Aberration / RGB edge prism
  if (effects.chromaticAberration > 0) {
    const shift = (effects.chromaticAberration / 100) * (width * 0.01) * (0.65 + 0.35 * Math.sin(timeSec * 6));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = `rgba(239, 68, 68, 0.28)`;
    ctx.lineWidth = Math.max(2, shift * 1.5);
    ctx.strokeRect(shift, 0, width - shift * 2, height);
    ctx.strokeStyle = `rgba(56, 189, 248, 0.28)`;
    ctx.strokeRect(-shift, 0, width + shift * 2, height);
    ctx.restore();
  }

  // VHS Scanlines
  if (effects.vhsScanlines > 0) {
    const lineAlpha = (effects.vhsScanlines / 100) * 0.26;
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${lineAlpha})`;
    const step = Math.max(3, Math.round(height / 180));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, step);
    }
    const barY = ((timeSec * 0.15) % 1) * height;
    ctx.fillStyle = `rgba(255, 255, 255, ${lineAlpha * 0.3})`;
    ctx.fillRect(0, barY, width, step * 3);
    ctx.restore();
  }

  // Film Grain
  if (effects.filmGrain > 0) {
    const grainAlpha = (effects.filmGrain / 100) * 0.14;
    const speckles = Math.round((effects.filmGrain / 100) * 260);
    const frameBucket = Math.floor(timeSec * 24);
    ctx.save();
    for (let i = 0; i < speckles; i++) {
      const gx = hashFloat(frameBucket * 97 + i * 2) * width;
      const gy = hashFloat(frameBucket * 97 + i * 2 + 1) * height;
      const light = i % 2 === 0;
      ctx.fillStyle = light ? `rgba(255,255,255,${grainAlpha})` : `rgba(0,0,0,${grainAlpha})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.restore();
  }

  // Vignette
  if (effects.vignette > 0) {
    const vigAlpha = (effects.vignette / 100) * 0.78;
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(5,6,9,${vigAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Cinema Letterbox Bars (2.39:1)
  if (effects.cinemaBars > 0) {
    const barHeight = Math.round(height * 0.125 * (effects.cinemaBars / 100));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, barHeight);
    ctx.fillRect(0, height - barHeight, width, barHeight);
  }

  // Live Song Audio Visualizer Bars
  if (effects.audioVisualizer > 0) {
    const barCount = 36;
    const visAlpha = (effects.audioVisualizer / 100) * 0.85;
    const barAreaW = width * 0.72;
    const startX = (width - barAreaW) / 2;
    const gap = barAreaW / barCount;
    const barW = Math.max(2, gap * 0.56);
    const baseY = height - (effects.cinemaBars > 0 ? height * 0.14 : height * 0.055);
    const maxH = height * 0.14 * (effects.audioVisualizer / 100);

    ctx.save();
    for (let i = 0; i < barCount; i++) {
      const freqWave =
        Math.abs(Math.sin(timeSec * (4.2 + i * 0.31) + i * 0.7)) * 0.55 +
        Math.abs(Math.cos(timeSec * 2.1 - i * 0.4)) * 0.45;
      const amp = Math.max(0.08, freqWave * (0.35 + energy * 0.95));
      const bh = Math.min(maxH, amp * maxH);
      ctx.fillStyle = `rgba(245, 158, 11, ${visAlpha})`;
      ctx.fillRect(startX + i * gap, baseY - bh, barW, bh);
    }
    ctx.restore();
  }

  // Cinematic Title Overlay
  if (effects.titleText.trim() || effects.subtitleText.trim()) {
    const fadeIn = Math.min(1, timeSec / Math.min(1.2, safeDur * 0.25));
    const fadeOut = Math.min(1, (safeDur - timeSec) / Math.min(1.0, safeDur * 0.2));
    const textAlpha = Math.max(0, Math.min(fadeIn, fadeOut));

    if (textAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = textAlpha;

      if (effects.titlePosition === 'bottom') {
        const scrim = ctx.createLinearGradient(0, height * 0.58, 0, height);
        scrim.addColorStop(0, 'rgba(0,0,0,0)');
        scrim.addColorStop(1, 'rgba(0,0,0,0.72)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, height * 0.58, width, height * 0.42);
      } else if (effects.titlePosition === 'top') {
        const scrim = ctx.createLinearGradient(0, 0, 0, height * 0.42);
        scrim.addColorStop(0, 'rgba(0,0,0,0.72)');
        scrim.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height * 0.42);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fillRect(0, 0, width, height);
      }

      const baseFont = Math.round(Math.min(width, height) * 0.062);
      const subFont = Math.round(baseFont * 0.44);
      const yAnchor =
        effects.titlePosition === 'top'
          ? height * 0.14
          : effects.titlePosition === 'center'
            ? height * 0.5
            : height * 0.84;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 16;

      if (effects.titleText.trim()) {
        ctx.font = `700 ${baseFont}px "Bricolage Grotesque", sans-serif`;
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(effects.titleText.trim(), width / 2, yAnchor);
      }
      if (effects.subtitleText.trim()) {
        ctx.font = `500 ${subFont}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.fillText(effects.subtitleText.trim(), width / 2, yAnchor + baseFont * 0.85);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

export interface ExportProgress {
  percent: number;
  currentFrame: number;
  totalFrames: number;
  stage: 'preparing' | 'rendering' | 'finalizing';
  engineLabel: string;
}

export async function exportVideoFile(
  photos: PhotoAsset[],
  settings: VideoProjectSettings,
  effects: VideoEffectsConfig,
  onProgress: (p: ExportProgress) => void,
  signal?: AbortSignal,
  songTrack: SongTrack | null = null
): Promise<{ blob: Blob; mimeType: string; extension: 'mp4' | 'webm' }> {
  if (photos.length === 0) {
    throw new Error('Select at least one photo or clip before exporting.');
  }

  onProgress({
    percent: 2,
    currentFrame: 0,
    totalFrames: settings.durationSeconds * settings.fps,
    stage: 'preparing',
    engineLabel: 'Loading timeline media',
  });

  const loadedMedia = await Promise.all(photos.map((p) => loadMediaElement(p)));
  const { width, height } = getExportDimensions(settings.aspectRatio, settings.quality);
  const fps = settings.fps;
  const durationSec = Math.min(60, Math.max(1, settings.durationSeconds));
  const totalFrames = Math.round(durationSec * fps);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  const syncAnyVideoClips = async (timeSec: number) => {
    const segDur = durationSec / Math.max(1, loadedMedia.length);
    const idx = Math.min(loadedMedia.length - 1, Math.floor(timeSec / segDur));
    const el = loadedMedia[idx];
    if (el instanceof HTMLVideoElement) {
      const localT = (timeSec - idx * segDur) * (effects.editorSpeed || 1);
      await seekVideoElement(el, localT);
    }
  };

  // Try fast WebCodecs MP4 export first (renders 60s in just seconds on PC & Android Chrome)
  const canUseWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  if (canUseWebCodecs) {
    const codecCandidates = [
      'avc1.42002a',
      'avc1.42E028',
      'avc1.42001f',
      'avc1.42E01E',
      'avc1.4d002a',
    ];
    const targetBitrate = settings.quality === '1080p' ? 6_000_000 : 3_200_000;
    let supportedCodec: string | null = null;
    for (const c of codecCandidates) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec: c,
          width,
          height,
          bitrate: targetBitrate,
          framerate: fps,
          latencyMode: 'realtime',
        });
        if (res.supported) {
          supportedCodec = c;
          break;
        }
      } catch {
        // try next codec
      }
    }

    if (supportedCodec) {
      let includeAudio = false;
      let audioChannels: Float32Array[] = [];
      const sampleRate = 44100;

      if (effects.ambientAudio !== 'none' && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        try {
          const audioCheck = await AudioEncoder.isConfigSupported({
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate,
            bitrate: 128000,
          });
          if (audioCheck.supported) {
            audioChannels = await renderAmbientAudioPCM(
              effects.ambientAudio,
              durationSec,
              sampleRate,
              songTrack
            );
            includeAudio = audioChannels.length === 2;
          }
        } catch {
          includeAudio = false;
        }
      }

      let videoEncoder: VideoEncoder | null = null;
      let audioEncoder: AudioEncoder | null = null;

      try {
        const target = new ArrayBufferTarget();
        const muxer = new Muxer({
          target,
          firstTimestampBehavior: 'offset',
          video: {
            codec: 'avc',
            width,
            height,
          },
          ...(includeAudio
            ? {
                audio: {
                  codec: 'aac',
                  numberOfChannels: 2,
                  sampleRate,
                },
              }
            : {}),
          fastStart: 'in-memory',
        });

        let encoderError: Error | null = null;
        videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            if (encoderError) return;
            try {
              muxer.addVideoChunk(chunk, meta);
            } catch (err) {
              encoderError = err instanceof Error ? err : new Error(String(err));
            }
          },
          error: (e) => {
            encoderError = e instanceof Error ? e : new Error(String(e));
          },
        });

        videoEncoder.configure({
          codec: supportedCodec,
          width,
          height,
          bitrate: targetBitrate,
          framerate: fps,
          latencyMode: 'realtime',
        });

        if (includeAudio) {
          audioEncoder = new AudioEncoder({
            output: (chunk, meta) => {
              if (encoderError) return;
              try {
                muxer.addAudioChunk(chunk, meta);
              } catch (err) {
                console.warn('Audio mux warning:', err);
              }
            },
            error: (e) => {
              console.warn('Audio encoder warning:', e);
            },
          });
          audioEncoder.configure({
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate,
            bitrate: 128000,
          });
        }

        const frameDurationUs = Math.round(1_000_000 / fps);

        for (let f = 0; f < totalFrames; f++) {
          if (signal?.aborted) {
            throw new Error('Export cancelled.');
          }
          if (encoderError) {
            throw encoderError;
          }

          const timeSec = f / fps;
          await syncAnyVideoClips(timeSec);
          renderFrameToCanvas(ctx, width, height, timeSec, durationSec, loadedMedia, effects, songTrack);

          const videoFrame = new VideoFrame(canvas, {
            timestamp: f * frameDurationUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(videoFrame, { keyFrame: f % (fps * 2) === 0 });
          videoFrame.close();

          if (f % 4 === 0 || f === totalFrames - 1) {
            onProgress({
              percent: Math.min(92, Math.round(((f + 1) / totalFrames) * 90) + 4),
              currentFrame: f + 1,
              totalFrames,
              stage: 'rendering',
              engineLabel: 'MP4 Hardware Encoder',
            });
            while (videoEncoder.encodeQueueSize > 8) {
              if (encoderError) throw encoderError;
              await new Promise((r) => setTimeout(r, 8));
            }
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        if (includeAudio && audioEncoder && audioChannels.length === 2) {
          const left = audioChannels[0];
          const right = audioChannels[1];
          const chunkSamples = 1024;
          for (let offset = 0; offset < left.length; offset += chunkSamples) {
            if (signal?.aborted) {
              throw new Error('Export cancelled.');
            }
            const count = Math.min(chunkSamples, left.length - offset);
            const planar = new Float32Array(count * 2);
            planar.set(left.subarray(offset, offset + count), 0);
            planar.set(right.subarray(offset, offset + count), count);
            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate,
              numberOfFrames: count,
              numberOfChannels: 2,
              timestamp: Math.round((offset / sampleRate) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
          }
          await audioEncoder.flush();
          audioEncoder.close();
          audioEncoder = null;
        }

        onProgress({
          percent: 96,
          currentFrame: totalFrames,
          totalFrames,
          stage: 'finalizing',
          engineLabel: 'Packaging MP4',
        });

        await videoEncoder.flush();
        if (encoderError) {
          throw encoderError;
        }
        videoEncoder.close();
        videoEncoder = null;
        muxer.finalize();

        const blob = new Blob([target.buffer], { type: 'video/mp4' });
        return { blob, mimeType: 'video/mp4', extension: 'mp4' };
      } catch (err) {
        try {
          if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
        } catch {}
        try {
          if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
        } catch {}
        if (err instanceof Error && err.message === 'Export cancelled.') {
          throw err;
        }
        // Fall through to universal MediaRecorder fallback if WebCodecs fails
        console.warn('WebCodecs MP4 export failed, falling back to MediaRecorder:', err);
      }
    }
  }

  // Fallback: Real-time MediaRecorder (universal compatibility)
  loadedMedia.forEach((el) => {
    if (el instanceof HTMLVideoElement) {
      el.currentTime = 0;
      el.playbackRate = effects.editorSpeed || 1;
      el.play().catch(() => {});
    }
  });

  const stream = canvas.captureStream(fps);
  const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const extension: 'mp4' | 'webm' = mimeType.includes('mp4') ? 'mp4' : 'webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: settings.quality === '1080p' ? 5_000_000 : 2_800_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
  });

  recorder.start(250);
  const startMs = performance.now();

  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal?.aborted) {
        recorder.stop();
        reject(new Error('Export cancelled.'));
        return;
      }
      const elapsedSec = (performance.now() - startMs) / 1000;
      const t = Math.min(durationSec, elapsedSec);
      renderFrameToCanvas(ctx, width, height, t, durationSec, loadedMedia, effects, songTrack);
      const currentFrame = Math.min(totalFrames, Math.round(t * fps));
      onProgress({
        percent: Math.min(96, Math.round((t / durationSec) * 94) + 3),
        currentFrame,
        totalFrames,
        stage: 'rendering',
        engineLabel: 'Live Stream Recorder',
      });
      if (elapsedSec >= durationSec) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

  loadedMedia.forEach((el) => {
    if (el instanceof HTMLVideoElement) {
      el.pause();
    }
  });

  recorder.stop();
  const blob = await stopPromise;
  return { blob, mimeType, extension };
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(timestampMs: number): { dosTime: number; dosDate: number } {
  const d = new Date(timestampMs);
  const year = Math.max(1980, d.getFullYear());
  const dosTime =
    ((d.getHours() & 0x1f) << 11) |
    ((d.getMinutes() & 0x3f) << 5) |
    ((d.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((d.getMonth() + 1) & 0x0f) << 5) |
    (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function buildUniqueVideoFilename(video: ExportedVideo, usedNames: Set<string>): string {
  const slug =
    video.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ed-multi-editor';
  const base = `${slug}-${video.durationSeconds}s`;
  let candidate = `${base}.${video.extension}`;
  let suffix = 2;
  while (usedNames.has(candidate)) {
    candidate = `${base}-${suffix}.${video.extension}`;
    suffix++;
  }
  usedNames.add(candidate);
  return candidate;
}

export async function exportVideosAsZip(
  videos: ExportedVideo[],
  onProgress?: (processed: number, total: number) => void
): Promise<Blob> {
  if (videos.length === 0) {
    throw new Error('Select at least one rendered video to download as ZIP.');
  }

  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const localChunks: ArrayBuffer[] = [];
  const centralEntries: ArrayBuffer[] = [];
  let offset = 0;

  for (let i = 0; i < videos.length; i++) {
    const video = videos[i];
    const resp = await fetch(video.url);
    if (!resp.ok) {
      throw new Error(`Could not read video "${video.title}" for archiving.`);
    }
    const rawBuffer = await resp.arrayBuffer();
    const data = new Uint8Array(rawBuffer);
    const crc = computeCrc32(data);
    const filename = buildUniqueVideoFilename(video, usedNames);
    const nameBytes = encoder.encode(filename);
    const { dosTime, dosDate } = toDosTimeDate(video.createdAt || Date.now());

    // Local File Header (30 bytes + filename)
    const localBuf = new ArrayBuffer(30 + nameBytes.length);
    const localHeader = new Uint8Array(localBuf);
    const lv = new DataView(localBuf);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method 0 (STORE)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.byteLength, true);
    lv.setUint32(22, data.byteLength, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localBuf, rawBuffer);

    // Central Directory File Header (46 bytes + filename)
    const centralBuf = new ArrayBuffer(46 + nameBytes.length);
    const centralHeader = new Uint8Array(centralBuf);
    const cv = new DataView(centralBuf);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.byteLength, true);
    cv.setUint32(24, data.byteLength, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralEntries.push(centralBuf);
    offset += localBuf.byteLength + rawBuffer.byteLength;

    onProgress?.(i + 1, videos.length);
  }

  let centralDirSize = 0;
  for (const entry of centralEntries) {
    centralDirSize += entry.byteLength;
  }

  // End of Central Directory Record (22 bytes)
  const eocdBuf = new ArrayBuffer(22);
  const ev = new DataView(eocdBuf);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, videos.length, true);
  ev.setUint16(10, videos.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localChunks, ...centralEntries, eocdBuf], { type: 'application/zip' });
}

