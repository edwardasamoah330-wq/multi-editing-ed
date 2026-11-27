import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Mic,
  MicOff,
  Music,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import {
  AspectRatio,
  PhotoAsset,
  SongTrack,
  VideoEffectsConfig,
  VideoProjectSettings,
} from '../types/studio';
import {
  ExportProgress,
  VisualMediaElement,
  loadMediaElement,
  renderFrameToCanvas,
} from '../engine/videoRenderer';
import { LiveAmbientPreview } from '../engine/audioSynth';
import { parsePickCommandLocally } from '../engine/pickCommandParser';

interface VideoPreviewStageProps {
  photos: PhotoAsset[];
  settings: VideoProjectSettings;
  effects: VideoEffectsConfig;
  songTrack: SongTrack | null;
  onUpdateSettings: (patch: Partial<VideoProjectSettings>) => void;
  onApplyEffectsPatch: (patch: Partial<VideoEffectsConfig>) => void;
  onOpenVideoEditor: (tab?: 'editor' | 'color' | 'livefx') => void;
  onMoveSequence?: (id: string, dir: 'up' | 'down') => void;
  onRemoveFromSequence?: (id: string) => void;
  onExportVideo: () => void;
  onCancelExport: () => void;
  exportProgress: ExportProgress | null;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DURATION_PRESETS = [
  { label: '1s', value: 1 },
  { label: '5s', value: 5 },
  { label: '15s', value: 15 },
  { label: '30s', value: 30 },
  { label: '60s (1m)', value: 60 },
];

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string }> = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
];

const QUICK_PICK_COMMANDS = [
  'Person walking across with warm sunset color',
  'Dog and person walking together',
  'Deer walking with fireflies and golden glow',
  'Couple walking with rainbow color pulse',
];

function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatShortSec(seconds: number): string {
  const clamped = Math.max(0, Math.round(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getPreviewDimensions(aspect: AspectRatio): { w: number; h: number } {
  switch (aspect) {
    case '9:16':
      return { w: 540, h: 960 };
    case '1:1':
      return { w: 720, h: 720 };
    case '4:5':
      return { w: 640, h: 800 };
    case '16:9':
    default:
      return { w: 960, h: 540 };
  }
}

export const VideoPreviewStage: React.FC<VideoPreviewStageProps> = ({
  photos,
  settings,
  effects,
  songTrack,
  onUpdateSettings,
  onApplyEffectsPatch,
  onOpenVideoEditor,
  onMoveSequence,
  onRemoveFromSequence,
  onExportVideo,
  onCancelExport,
  exportProgress,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioPreviewRef = useRef<LiveAmbientPreview | null>(null);
  const loadedMediaRef = useRef<VisualMediaElement[]>([]);
  const pickAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [mediaReady, setMediaReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const timeRef = useRef(0);

  const [pickCommand, setPickCommand] = useState('');
  const [isPicking, setIsPicking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [pickNote, setPickNote] = useState<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  // Sync current time if duration shrinks below current playhead
  useEffect(() => {
    if (timeRef.current > settings.durationSeconds) {
      timeRef.current = 0;
      setCurrentTime(0);
    }
  }, [settings.durationSeconds]);

  // Decode photo and video clip assets for instant preview & scrubbing
  useEffect(() => {
    let cancelled = false;
    setMediaReady(false);

    Promise.all(photos.map((p) => loadMediaElement(p)))
      .then((elements) => {
        if (cancelled) return;
        loadedMediaRef.current = elements;
        setMediaReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          loadedMediaRef.current = [];
          setMediaReady(true);
        }
      });

    return () => {
      cancelled = true;
      loadedMediaRef.current.forEach((el) => {
        if (el instanceof HTMLVideoElement) {
          try {
            el.pause();
          } catch {}
        }
      });
    };
  }, [photos]);

  // Manage live ambient / song audio preview
  const togglePlay = () => {
    if (!audioPreviewRef.current) {
      audioPreviewRef.current = new LiveAmbientPreview();
    }
    const next = !isPlaying;
    setIsPlaying(next);
    if (next && effects.ambientAudio !== 'none') {
      audioPreviewRef.current.start(effects.ambientAudio, songTrack, timeRef.current);
    } else {
      audioPreviewRef.current.stop();
    }
  };

  useEffect(() => {
    if (!audioPreviewRef.current) return;
    if (!isPlaying || effects.ambientAudio === 'none') {
      audioPreviewRef.current.stop();
    } else {
      audioPreviewRef.current.start(effects.ambientAudio, songTrack, timeRef.current);
    }
  }, [isPlaying, effects.ambientAudio, songTrack?.id, songTrack?.startOffsetSec]);

  useEffect(() => {
    if (!audioPreviewRef.current || !isPlaying) return;
    audioPreviewRef.current.updateVolume(effects.ambientAudio, songTrack);
  }, [songTrack?.volume, effects.ambientAudio, isPlaying, songTrack]);

  useEffect(() => {
    return () => {
      audioPreviewRef.current?.stop();
      pickAbortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  // Main preview animation loop + HTMLVideoElement sync
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const { w, h } = getPreviewDimensions(settings.aspectRatio);

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlaying && !exportProgress) {
        timeRef.current += dt;
        if (timeRef.current >= settings.durationSeconds) {
          timeRef.current = 0;
          if (audioPreviewRef.current && effects.ambientAudio === 'custom-song' && songTrack) {
            audioPreviewRef.current.stop();
            audioPreviewRef.current.start(effects.ambientAudio, songTrack, 0);
          }
        }
        setCurrentTime(timeRef.current);
      }

      const count = loadedMediaRef.current.length;
      if (count > 0) {
        const segDur = settings.durationSeconds / count;
        const activeIdx = Math.min(count - 1, Math.floor(timeRef.current / segDur));
        const localT = (timeRef.current - activeIdx * segDur) * (effects.editorSpeed || 1);

        loadedMediaRef.current.forEach((el, idx) => {
          if (!(el instanceof HTMLVideoElement)) return;
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 10;
          const targetT = ((localT % dur) + dur) % dur;

          if (idx === activeIdx && isPlaying && !exportProgress) {
            el.playbackRate = Math.min(2, Math.max(0.5, effects.editorSpeed || 1));
            if (el.paused) {
              el.currentTime = targetT;
              el.play().catch(() => {});
            } else if (Math.abs(el.currentTime - targetT) > 0.35) {
              el.currentTime = targetT;
            }
          } else {
            if (!el.paused) el.pause();
            if (idx === activeIdx && Math.abs(el.currentTime - targetT) > 0.08) {
              el.currentTime = targetT;
            }
          }
        });
      }

      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderFrameToCanvas(
            ctx,
            w,
            h,
            timeRef.current,
            settings.durationSeconds,
            loadedMediaRef.current,
            effects,
            songTrack
          );
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    settings.durationSeconds,
    settings.aspectRatio,
    effects,
    songTrack,
    mediaReady,
    exportProgress,
  ]);

  const handleScrub = (val: number) => {
    timeRef.current = val;
    setCurrentTime(val);
    if (isPlaying && audioPreviewRef.current && effects.ambientAudio === 'custom-song' && songTrack) {
      audioPreviewRef.current.stop();
      audioPreviewRef.current.start(effects.ambientAudio, songTrack, val);
    }
  };

  const handleRestart = () => {
    timeRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(true);
    if (audioPreviewRef.current && effects.ambientAudio !== 'none') {
      audioPreviewRef.current.stop();
      audioPreviewRef.current.start(effects.ambientAudio, songTrack, 0);
    }
  };

  const runPickCommand = async (rawCmd: string, andRender = false) => {
    const trimmed = rawCmd.trim();
    if (!trimmed || isPicking) return;

    const controller = new AbortController();
    pickAbortRef.current = controller;
    setIsPicking(true);
    setPickNote(null);

    try {
      const localPatch = parsePickCommandLocally(trimmed);
      let appliedNote = localPatch.summaryNote;
      let patchToApply: Partial<VideoEffectsConfig> = { ...localPatch };

      if (navigator.onLine) {
        try {
          const activeImg = photos[0]?.dataUrl?.startsWith('data:image/')
            ? photos[0].dataUrl
            : '';
          const resp = await fetch('/api/ai/pick-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              command: trimmed,
              durationSeconds: settings.durationSeconds,
              imageDataUrl: activeImg,
            }),
          });
          const raw = await resp.text();
          if (resp.ok && raw) {
            const parsed = JSON.parse(raw) as Partial<VideoEffectsConfig> & {
              summaryNote?: string;
            };
            patchToApply = {
              liveHuman: parsed.liveHuman ?? localPatch.liveHuman ?? effects.liveHuman,
              humanCount:
                typeof parsed.humanCount === 'number' && parsed.humanCount >= 1
                  ? Math.min(6, parsed.humanCount)
                  : localPatch.humanCount ?? effects.humanCount,
              humanSpeed:
                typeof parsed.humanSpeed === 'number'
                  ? Math.min(200, Math.max(40, parsed.humanSpeed))
                  : localPatch.humanSpeed ?? effects.humanSpeed,
              humanDirection:
                parsed.humanDirection === 'left' || parsed.humanDirection === 'right'
                  ? parsed.humanDirection
                  : localPatch.humanDirection ?? effects.humanDirection,
              liveAnimal: parsed.liveAnimal ?? localPatch.liveAnimal ?? effects.liveAnimal,
              animalCount:
                typeof parsed.animalCount === 'number' && parsed.animalCount >= 1
                  ? Math.min(12, parsed.animalCount)
                  : localPatch.animalCount ?? effects.animalCount,
              animalSpeed:
                typeof parsed.animalSpeed === 'number'
                  ? Math.min(200, Math.max(40, parsed.animalSpeed))
                  : localPatch.animalSpeed ?? effects.animalSpeed,
              animalDirection:
                parsed.animalDirection === 'auto' ||
                parsed.animalDirection === 'left' ||
                parsed.animalDirection === 'right'
                  ? parsed.animalDirection
                  : localPatch.animalDirection ?? effects.animalDirection,
              motion: parsed.motion ?? localPatch.motion ?? effects.motion,
              colorGrade: parsed.colorGrade ?? localPatch.colorGrade ?? effects.colorGrade,
              colorEffect: parsed.colorEffect ?? localPatch.colorEffect ?? effects.colorEffect,
              colorEffectIntensity:
                typeof parsed.colorEffectIntensity === 'number'
                  ? Math.min(100, Math.max(0, parsed.colorEffectIntensity))
                  : localPatch.colorEffectIntensity ?? effects.colorEffectIntensity,
              particles: parsed.particles ?? localPatch.particles ?? effects.particles,
            };
            if (typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()) {
              appliedNote = parsed.summaryNote.trim();
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Silently use localPatch fallback so Pick Command always completes cleanly
        }
      }

      if (controller.signal.aborted) return;

      onApplyEffectsPatch(patchToApply);
      setPickNote(appliedNote);
      timeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);

      if (andRender && photos.length > 0) {
        onExportVideo();
      }
    } finally {
      pickAbortRef.current = null;
      setIsPicking(false);
    }
  };

  const toggleVoiceListen = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const Ctor = (
      window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
      if (spoken) {
        setPickCommand(spoken);
        runPickCommand(spoken, false);
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const aspectBoxClass =
    settings.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[340px] lg:max-h-[450px]'
      : settings.aspectRatio === '1:1'
        ? 'aspect-square max-h-[340px] lg:max-h-[440px]'
        : settings.aspectRatio === '4:5'
          ? 'aspect-[4/5] max-h-[340px] lg:max-h-[440px]'
          : 'aspect-video w-full max-h-[300px] lg:max-h-[440px]';

  const segDur = photos.length > 0 ? settings.durationSeconds / photos.length : settings.durationSeconds;
  const activeClipIdx =
    photos.length > 0
      ? Math.min(photos.length - 1, Math.floor(currentTime / Math.max(0.05, segDur)))
      : 0;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Top Viewport Settings Bar + Video Editing & Color FX Jump Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131720] border border-white/8">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateSettings({ aspectRatio: opt.id })}
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.aspectRatio === opt.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenVideoEditor('editor')}
            className="min-h-[36px] px-3 rounded-lg bg-[#131720] border border-amber-500/40 hover:border-amber-400 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Video Editing</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenVideoEditor('color')}
            className="min-h-[36px] px-3 rounded-lg bg-[#131720] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>Color FX</span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131720] border border-white/8">
            {(['720p', '1080p'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onUpdateSettings({ quality: q })}
                className={`min-h-[32px] px-2 rounded-md text-xs font-mono-num transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.quality === q
                    ? 'bg-white/14 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131720] border border-white/8">
            {([24, 30] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => onUpdateSettings({ fps })}
                className={`min-h-[32px] px-2 rounded-md text-xs font-mono-num transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.fps === fps
                    ? 'bg-white/14 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {fps}fps
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Preview Canvas Frame */}
      <div className="rounded-xl bg-[#07080C] border border-white/8 p-3 lg:p-4 flex items-center justify-center relative overflow-hidden">
        <div
          className={`relative mx-auto flex items-center justify-center overflow-hidden rounded-lg bg-black ${aspectBoxClass}`}
        >
          <canvas ref={canvasRef} className="w-full h-full object-contain block" />
          {photos.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 bg-[#0B0D12]/90">
              <Film className="w-8 h-8 text-slate-500 mb-2" />
              <p className="text-sm font-medium text-slate-300">
                Select or generate a photo or clip to preview
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Pick Command: Animate Photo with Walking Humans, Animals & Color Video Effects */}
      <div className="rounded-xl bg-[#131720] border border-white/8 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-white">
            Pick Command — Live Human, Animal & Color Video
          </h2>
          {pickNote && (
            <span className="text-[11px] text-amber-300 truncate max-w-[55%]">{pickNote}</span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runPickCommand(pickCommand, false);
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <input
            type="text"
            value={pickCommand}
            onChange={(e) => setPickCommand(e.target.value)}
            placeholder="Command: e.g. person walk, dog walk, warm sunset color…"
            className="flex-1 min-w-[180px] min-h-[44px] rounded-lg bg-[#0B0D12] border border-white/10 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />

          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceListen}
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-red-500/20 border-red-500/50 text-red-200'
                  : 'bg-[#0B0D12] border-white/10 text-slate-200 hover:border-white/25'
              }`}
              title={isListening ? 'Stop listening' : 'Listen to voice command'}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>Listening…</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 text-amber-400" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}

          {isPicking ? (
            <button
              type="button"
              onClick={() => pickAbortRef.current?.abort()}
              className="min-h-[44px] px-3.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!pickCommand.trim() || photos.length === 0}
              className="min-h-[44px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Pick Live</span>
            </button>
          )}
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PICK_COMMANDS.map((cmd, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setPickCommand(cmd);
                runPickCommand(cmd, false);
              }}
              className="text-[11px] text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-md px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Transport, Editor Clip Strip & Timeline Scrubber */}
      <div className="rounded-xl bg-[#131720] border border-white/8 p-3.5 lg:p-4 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/14 text-white transition-colors shrink-0 cursor-pointer"
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={handleRestart}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Restart playback"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="flex-1 flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={settings.durationSeconds}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              aria-label="Video timeline scrubber"
              className="studio-slider w-full"
            />
          </div>

          <div className="text-xs font-mono-num text-slate-300 whitespace-nowrap shrink-0">
            <span className="text-white font-medium">{formatTimecode(currentTime)}</span>
            <span className="text-slate-500"> / {formatTimecode(settings.durationSeconds)}</span>
          </div>
        </div>

        {/* Visual Video Editor Clip Strip */}
        {photos.length > 0 && (
          <div className="pt-2 border-t border-white/8 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">Editor Timeline</span>
              <span className="font-mono-num">
                {photos.length} clip{photos.length === 1 ? '' : 's'} · {effects.editorSpeed.toFixed(1)}x speed
                {songTrack && effects.ambientAudio === 'custom-song'
                  ? ` · Song: ${songTrack.name}`
                  : ''}
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((clip, idx) => {
                const startT = idx * segDur;
                const endT = (idx + 1) * segDur;
                const isActive = idx === activeClipIdx;
                return (
                  <div
                    key={clip.id}
                    className={`group shrink-0 w-36 rounded-lg border p-1.5 transition-colors bg-[#0B0D12] ${
                      isActive ? 'border-amber-500/80' : 'border-white/8 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleScrub(startT + 0.01)}
                      className="w-full text-left flex items-center gap-2 cursor-pointer"
                    >
                      {clip.kind === 'video' ? (
                        <div className="w-10 h-7 rounded bg-slate-900 shrink-0 flex items-center justify-center border border-white/10">
                          <Film className="w-3.5 h-3.5 text-amber-400" />
                        </div>
                      ) : (
                        <img
                          src={clip.dataUrl}
                          alt={clip.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-7 rounded object-cover bg-slate-900 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-white truncate">
                          {clip.name}
                        </div>
                        <div className="text-[10px] font-mono-num text-slate-400">
                          {formatShortSec(startT)}–{formatShortSec(endT)}
                        </div>
                      </div>
                    </button>

                    {(onMoveSequence || onRemoveFromSequence) && photos.length > 1 && (
                      <div className="mt-1 pt-1 border-t border-white/6 flex items-center justify-between">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveSequence?.(clip.id, 'up')}
                            className="p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                            aria-label="Move clip left"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === photos.length - 1}
                            onClick={() => onMoveSequence?.(clip.id, 'down')}
                            className="p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                            aria-label="Move clip right"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveFromSequence?.(clip.id)}
                          className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                          aria-label={`Remove ${clip.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {songTrack && effects.ambientAudio === 'custom-song' && (
              <div className="flex items-center gap-2 rounded-lg bg-[#0B0D12] border border-amber-500/25 px-2.5 py-1.5 text-[11px]">
                <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-slate-200 truncate flex-1">{songTrack.name}</span>
                <span className="font-mono-num text-slate-400 shrink-0">
                  Vol {songTrack.volume}% · Offset {formatShortSec(songTrack.startOffsetSec)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Duration Control: 1s to 60s (1 Minute) */}
        <div className="pt-2 border-t border-white/8 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="duration-slider" className="text-xs font-semibold text-slate-200">
              Video Duration (1s – 60s)
            </label>
            <span className="text-xs font-mono-num text-amber-400 font-semibold">
              {settings.durationSeconds === 60
                ? '1 minute (60s)'
                : `${settings.durationSeconds} second${settings.durationSeconds === 1 ? '' : 's'}`}
            </span>
          </div>

          <input
            id="duration-slider"
            type="range"
            min={1}
            max={60}
            step={1}
            value={settings.durationSeconds}
            onChange={(e) => onUpdateSettings({ durationSeconds: parseInt(e.target.value, 10) })}
            className="studio-slider w-full"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {DURATION_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => onUpdateSettings({ durationSeconds: preset.value })}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-mono-num transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.durationSeconds === preset.value
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/45 font-semibold'
                    : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Render / Generate Video + Video Editing Action Row */}
        <div className="pt-2 border-t border-white/8">
          {exportProgress ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-300 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{exportProgress.engineLabel}</span>
                </div>
                <div className="font-mono-num text-slate-300">
                  {exportProgress.currentFrame}/{exportProgress.totalFrames} frames ·{' '}
                  {exportProgress.percent}%
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-150"
                  style={{ width: `${exportProgress.percent}%` }}
                />
              </div>
              <button
                type="button"
                onClick={onCancelExport}
                className="w-full min-h-[44px] rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Render</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={photos.length === 0}
                onClick={onExportVideo}
                className="flex-1 min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-500/10 active:scale-[0.99] transition-all cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>
                  {settings.durationSeconds === 60
                    ? 'Generate 1-Minute Video'
                    : `Generate ${settings.durationSeconds}s Video`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenVideoEditor('editor')}
                className="min-h-[48px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scissors className="w-4 h-4 text-amber-400" />
                <span>Edit Video</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
