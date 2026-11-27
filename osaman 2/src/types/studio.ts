export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type MotionPreset =
  | 'ken-burns-in'
  | 'ken-burns-out'
  | 'pan-left'
  | 'pan-right'
  | 'drift-float'
  | 'handheld'
  | 'zoom-pulse'
  | 'cinematic-tilt';

export type ColorGrade =
  | 'natural'
  | 'cinema-teal'
  | 'golden-hour'
  | 'noir-film'
  | 'dusk-amber'
  | 'mist-fade'
  | 'vivid';

export type ParticleType =
  | 'none'
  | 'dust'
  | 'rain'
  | 'snow'
  | 'embers'
  | 'bokeh'
  | 'starlight'
  | 'confetti';

export type TransitionType = 'crossfade' | 'dip-black' | 'slide' | 'flash';

export type LiveAnimalType =
  | 'none'
  | 'butterflies'
  | 'birds'
  | 'fireflies'
  | 'koi-fish'
  | 'deer'
  | 'cats'
  | 'dogs'
  | 'horses'
  | 'dolphins'
  | 'dragonflies';

export type LiveHumanType =
  | 'none'
  | 'person-walk'
  | 'couple-walk'
  | 'runner'
  | 'hiker';

export type ColorVideoEffect =
  | 'none'
  | 'rainbow-pulse'
  | 'warm-sunset'
  | 'cool-ocean'
  | 'neon-duotone'
  | 'prism-aura'
  | 'golden-glow';

export type AmbientAudioType =
  | 'none'
  | 'warm-pad'
  | 'lofi-beat'
  | 'cinema-swell'
  | 'rain-wash'
  | 'pulse-drone'
  | 'custom-song';

export interface PhotoAsset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  source: 'sample' | 'upload' | 'ai-generated';
  kind?: 'photo' | 'video';
  videoDurationSec?: number;
  createdAt: number;
}

export interface SongTrack {
  id: string;
  name: string;
  dataUrl: string;
  durationSec: number;
  volume: number; // 0..100
  startOffsetSec: number;
  buffer: AudioBuffer;
  energyEnvelope: number[]; // normalized 0..1 samples at 20Hz
}

export interface VideoEffectsConfig {
  motion: MotionPreset;
  motionIntensity: number; // 0..100
  colorGrade: ColorGrade;
  gradeIntensity: number; // 0..100
  colorEffect: ColorVideoEffect;
  colorEffectIntensity: number; // 0..100
  particles: ParticleType;
  particleDensity: number; // 0..100
  liveAnimal: LiveAnimalType;
  animalCount: number; // 1..12
  animalScale: number; // 50..150
  animalSpeed: number; // 40..200
  animalDirection: 'auto' | 'right' | 'left';
  liveHuman: LiveHumanType;
  humanCount: number; // 1..6
  humanScale: number; // 50..150
  humanSpeed: number; // 40..200
  humanDirection: 'right' | 'left';
  filmGrain: number; // 0..100
  vignette: number; // 0..100
  lightLeak: number; // 0..100
  chromaticAberration: number; // 0..100
  vhsScanlines: number; // 0..100
  bloomGlow: number; // 0..100
  // Live Video Editor & FX extensions
  glitchPulse: number; // 0..100
  anaglyph3D: number; // 0..100
  pixelMosaic: number; // 0..100
  cinemaBars: number; // 0..100
  mirrorKaleidoscope: boolean;
  audioVisualizer: number; // 0..100
  beatPulse: number; // 0..100
  brightness: number; // -50..50
  contrast: number; // -50..50
  saturation: number; // -50..50
  warmth: number; // -50..50
  editorZoom: number; // 1.0..2.0
  editorRotation: number; // -180..180
  editorFlipX: boolean;
  editorSpeed: number; // 0.5..2.0
  transition: TransitionType;
  titleText: string;
  subtitleText: string;
  titlePosition: 'bottom' | 'center' | 'top';
  ambientAudio: AmbientAudioType;
}

export interface VideoProjectSettings {
  durationSeconds: number; // 1..60
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  quality: '720p' | '1080p';
}

export interface ExportedVideo {
  id: string;
  title: string;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  sizeBytes: number;
  durationSeconds: number;
  aspectRatio: AspectRatio;
  createdAt: number;
  thumbnailUrl: string;
}

export const DEFAULT_EFFECTS: VideoEffectsConfig = {
  motion: 'ken-burns-in',
  motionIntensity: 62,
  colorGrade: 'natural',
  gradeIntensity: 75,
  colorEffect: 'none',
  colorEffectIntensity: 65,
  particles: 'dust',
  particleDensity: 40,
  liveAnimal: 'none',
  animalCount: 5,
  animalScale: 100,
  animalSpeed: 100,
  animalDirection: 'auto',
  liveHuman: 'none',
  humanCount: 1,
  humanScale: 100,
  humanSpeed: 100,
  humanDirection: 'right',
  filmGrain: 18,
  vignette: 35,
  lightLeak: 22,
  chromaticAberration: 0,
  vhsScanlines: 0,
  bloomGlow: 16,
  glitchPulse: 0,
  anaglyph3D: 0,
  pixelMosaic: 0,
  cinemaBars: 0,
  mirrorKaleidoscope: false,
  audioVisualizer: 0,
  beatPulse: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  editorZoom: 1.0,
  editorRotation: 0,
  editorFlipX: false,
  editorSpeed: 1.0,
  transition: 'crossfade',
  titleText: '',
  subtitleText: '',
  titlePosition: 'bottom',
  ambientAudio: 'warm-pad',
};

export const DEFAULT_PROJECT_SETTINGS: VideoProjectSettings = {
  durationSeconds: 15,
  aspectRatio: '16:9',
  fps: 30,
  quality: '720p',
};
