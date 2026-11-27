import React, { useEffect, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  Loader2,
  Music,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  AmbientAudioType,
  ColorGrade,
  ColorVideoEffect,
  DEFAULT_EFFECTS,
  LiveAnimalType,
  LiveHumanType,
  MotionPreset,
  ParticleType,
  PhotoAsset,
  SongTrack,
  TransitionType,
  VideoEffectsConfig,
} from '../types/studio';
import { decodeSongFile } from '../engine/audioSynth';

export type InspectorTab = 'editor' | 'motion' | 'livefx' | 'color' | 'audio';

interface EffectsPanelProps {
  effects: VideoEffectsConfig;
  onChange: (patch: Partial<VideoEffectsConfig>) => void;
  onReset: () => void;
  activePhoto: PhotoAsset | undefined;
  durationSeconds: number;
  songTrack: SongTrack | null;
  onSetSongTrack: (track: SongTrack | null) => void;
  onUpdateSongTrack: (patch: Partial<Pick<SongTrack, 'volume' | 'startOffsetSec'>>) => void;
  requestedTab?: { tab: InspectorTab; nonce: number } | null;
}

const MOTION_PRESETS: Array<{ id: MotionPreset; label: string }> = [
  { id: 'ken-burns-in', label: 'Zoom In' },
  { id: 'ken-burns-out', label: 'Zoom Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
  { id: 'drift-float', label: 'Float Drift' },
  { id: 'handheld', label: 'Handheld' },
  { id: 'zoom-pulse', label: 'Rhythm Pulse' },
  { id: 'cinematic-tilt', label: 'Cinema Tilt' },
];

const PARTICLE_OPTIONS: Array<{ id: ParticleType; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'dust', label: 'Dust Motes' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
  { id: 'embers', label: 'Embers' },
  { id: 'bokeh', label: 'Warm Bokeh' },
  { id: 'starlight', label: 'Starlight' },
  { id: 'confetti', label: 'Confetti' },
];

const ANIMAL_OPTIONS: Array<{ id: LiveAnimalType; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'butterflies', label: 'Butterflies' },
  { id: 'birds', label: 'Sky Birds' },
  { id: 'fireflies', label: 'Fireflies' },
  { id: 'koi-fish', label: 'Koi Fish' },
  { id: 'deer', label: 'Forest Deer' },
  { id: 'dogs', label: 'Dogs' },
  { id: 'cats', label: 'Cats' },
  { id: 'horses', label: 'Horses' },
  { id: 'dolphins', label: 'Dolphins' },
  { id: 'dragonflies', label: 'Dragonflies' },
];

const HUMAN_OPTIONS: Array<{ id: LiveHumanType; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'person-walk', label: 'Person Walk' },
  { id: 'couple-walk', label: 'Couple Walk' },
  { id: 'runner', label: 'Runner' },
  { id: 'hiker', label: 'Hiker' },
];

const COLOR_VIDEO_EFFECTS: Array<{ id: ColorVideoEffect; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'rainbow-pulse', label: 'Rainbow Pulse' },
  { id: 'warm-sunset', label: 'Warm Sunset' },
  { id: 'cool-ocean', label: 'Cool Ocean' },
  { id: 'neon-duotone', label: 'Neon Duotone' },
  { id: 'prism-aura', label: 'Prism Aura' },
  { id: 'golden-glow', label: 'Golden Glow' },
];

const COLOR_GRADES: Array<{ id: ColorGrade; label: string }> = [
  { id: 'natural', label: 'Natural' },
  { id: 'cinema-teal', label: 'Cinema Teal' },
  { id: 'golden-hour', label: 'Golden Hour' },
  { id: 'noir-film', label: 'Noir B&W' },
  { id: 'dusk-amber', label: 'Dusk Amber' },
  { id: 'mist-fade', label: 'Mist Fade' },
  { id: 'vivid', label: 'Vivid' },
];

const TRANSITIONS: Array<{ id: TransitionType; label: string }> = [
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'dip-black', label: 'Dip Black' },
  { id: 'slide', label: 'Slide' },
  { id: 'flash', label: 'Light Flash' },
];

const AUDIO_OPTIONS: Array<{ id: AmbientAudioType; label: string }> = [
  { id: 'none', label: 'Silent' },
  { id: 'warm-pad', label: 'Warm Pad' },
  { id: 'lofi-beat', label: 'Lo-Fi Beat' },
  { id: 'cinema-swell', label: 'Cinema Swell' },
  { id: 'rain-wash', label: 'Rain Wash' },
  { id: 'pulse-drone', label: 'Pulse Drone' },
];

const SliderRow: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  formatValue?: (v: number) => string;
  onChange: (v: number) => void;
}> = ({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  suffix = '%',
  formatValue,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono-num text-slate-400">
        {formatValue ? formatValue(value) : `${value}${suffix}`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      aria-label={label}
      className="studio-slider w-full"
    />
  </div>
);

export const EffectsPanel: React.FC<EffectsPanelProps> = ({
  effects,
  onChange,
  onReset,
  activePhoto,
  durationSeconds,
  songTrack,
  onSetSongTrack,
  onUpdateSongTrack,
  requestedTab,
}) => {
  const [tab, setTab] = useState<InspectorTab>('editor');
  const [moodPrompt, setMoodPrompt] = useState('');
  const [isDirecting, setIsDirecting] = useState(false);
  const [directorNote, setDirectorNote] = useState<string | null>(null);
  const [directorError, setDirectorError] = useState<string | null>(null);
  const [songLoading, setSongLoading] = useState(false);
  const [songError, setSongError] = useState<string | null>(null);

  useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const directAbortRef = useRef<AbortController | null>(null);
  const songInputRef = useRef<HTMLInputElement | null>(null);

  const handleStopDirect = () => {
    directAbortRef.current?.abort();
  };

  const handleAutoDirect = async () => {
    if (isDirecting) return;
    const controller = new AbortController();
    directAbortRef.current = controller;
    setIsDirecting(true);
    setDirectorError(null);

    try {
      const resp = await fetch('/api/ai/direct-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: moodPrompt,
          durationSeconds,
          imageDataUrl: activePhoto?.dataUrl?.startsWith('data:image/') ? activePhoto.dataUrl : '',
        }),
      });
      const raw = await resp.text();
      let data: Partial<VideoEffectsConfig> & { error?: string; directorNote?: string } = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(
          resp.ok
            ? 'Received an invalid response from the AI director.'
            : `AI director unavailable (HTTP ${resp.status}). Please adjust controls manually or retry.`
        );
      }
      if (!resp.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Could not auto-direct video effects.'
        );
      }
      if (controller.signal.aborted) return;

      onChange({
        motion: data.motion || DEFAULT_EFFECTS.motion,
        motionIntensity:
          typeof data.motionIntensity === 'number' && Number.isFinite(data.motionIntensity)
            ? data.motionIntensity
            : 65,
        colorGrade: data.colorGrade || DEFAULT_EFFECTS.colorGrade,
        gradeIntensity:
          typeof data.gradeIntensity === 'number' && Number.isFinite(data.gradeIntensity)
            ? data.gradeIntensity
            : 75,
        particles: data.particles || 'dust',
        particleDensity:
          typeof data.particleDensity === 'number' && Number.isFinite(data.particleDensity)
            ? data.particleDensity
            : 40,
        liveAnimal: (data.liveAnimal as LiveAnimalType) || effects.liveAnimal || 'none',
        filmGrain:
          typeof data.filmGrain === 'number' && Number.isFinite(data.filmGrain)
            ? data.filmGrain
            : 20,
        vignette:
          typeof data.vignette === 'number' && Number.isFinite(data.vignette)
            ? data.vignette
            : 35,
        lightLeak:
          typeof data.lightLeak === 'number' && Number.isFinite(data.lightLeak)
            ? data.lightLeak
            : 25,
        chromaticAberration:
          typeof data.chromaticAberration === 'number' && Number.isFinite(data.chromaticAberration)
            ? data.chromaticAberration
            : 0,
        vhsScanlines:
          typeof data.vhsScanlines === 'number' && Number.isFinite(data.vhsScanlines)
            ? data.vhsScanlines
            : 0,
        bloomGlow:
          typeof data.bloomGlow === 'number' && Number.isFinite(data.bloomGlow)
            ? data.bloomGlow
            : 20,
        ambientAudio:
          songTrack && effects.ambientAudio === 'custom-song'
            ? 'custom-song'
            : data.ambientAudio || 'warm-pad',
        titleText: typeof data.titleText === 'string' ? data.titleText : '',
        subtitleText: typeof data.subtitleText === 'string' ? data.subtitleText : '',
      });
      setDirectorNote(
        typeof data.directorNote === 'string'
          ? data.directorNote
          : 'Applied AI motion & effect direction.'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setDirectorError(err instanceof Error ? err.message : 'Auto-direct failed.');
    } finally {
      directAbortRef.current = null;
      setIsDirecting(false);
    }
  };

  const handleSongUpload = async (file: File | undefined) => {
    if (!file) return;
    setSongError(null);
    setSongLoading(true);
    try {
      const track = await decodeSongFile(file);
      onSetSongTrack(track);
    } catch (err) {
      setSongError(
        err instanceof Error ? err.message : 'Could not decode song file.'
      );
    } finally {
      setSongLoading(false);
    }
  };

  const resetEditorOnly = () => {
    onChange({
      editorZoom: 1.0,
      editorRotation: 0,
      editorFlipX: false,
      editorSpeed: 1.0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      warmth: 0,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* AI Auto-Director with Stop interlock */}
      <section className="rounded-xl bg-[#131720] border border-white/8 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">AI Effect Director</h2>
          <button
            type="button"
            onClick={() => {
              onReset();
              setDirectorNote(null);
            }}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All</span>
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={moodPrompt}
            onChange={(e) => setMoodPrompt(e.target.value)}
            placeholder="Mood (e.g. dreamy sunset, music neon)…"
            className="flex-1 min-w-0 min-h-[44px] rounded-lg bg-[#0B0D12] border border-white/10 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
          {isDirecting ? (
            <button
              type="button"
              onClick={handleStopDirect}
              className="min-h-[44px] px-3.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-semibold hover:bg-red-500/30 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAutoDirect}
              className="min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-white/16 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Auto-Direct</span>
            </button>
          )}
        </div>

        {directorNote && (
          <p className="text-xs text-amber-300/90 leading-relaxed">{directorNote}</p>
        )}
        {directorError && (
          <p className="text-xs text-red-400 leading-relaxed" role="alert">
            {directorError}
          </p>
        )}
      </section>

      {/* Segmented Video Editor & Effects Inspector Tabs */}
      <div className="rounded-xl bg-[#131720] border border-white/8 p-4 space-y-4">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0B0D12] border border-white/8">
          {(
            [
              { id: 'editor', label: 'Editor' },
              { id: 'motion', label: 'Motion' },
              { id: 'livefx', label: 'Live FX' },
              { id: 'color', label: 'Color' },
              { id: 'audio', label: 'Audio' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'bg-[#191E29] text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'editor' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">Transform & Speed</p>
              <button
                type="button"
                onClick={resetEditorOnly}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Reset Editor
              </button>
            </div>

            <SliderRow
              label="Crop / Zoom"
              value={effects.editorZoom}
              min={1}
              max={2}
              step={0.05}
              formatValue={(v) => `${v.toFixed(2)}×`}
              onChange={(v) => onChange({ editorZoom: v })}
            />

            <SliderRow
              label="Rotation"
              value={effects.editorRotation}
              min={-180}
              max={180}
              step={1}
              suffix="°"
              onChange={(v) => onChange({ editorRotation: v })}
            />

            <SliderRow
              label="Clip Speed"
              value={effects.editorSpeed}
              min={0.5}
              max={2.0}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)}×`}
              onChange={(v) => onChange({ editorSpeed: v })}
            />

            <button
              type="button"
              onClick={() => onChange({ editorFlipX: !effects.editorFlipX })}
              className={`w-full min-h-[42px] px-3 rounded-lg text-xs font-medium inline-flex items-center justify-between transition-colors cursor-pointer ${
                effects.editorFlipX
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                  : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <FlipHorizontal2 className="w-4 h-4" />
                <span>Flip Horizontal</span>
              </span>
              <span>{effects.editorFlipX ? 'On' : 'Off'}</span>
            </button>

            <div className="pt-2 border-t border-white/8 space-y-3.5">
              <p className="text-xs font-semibold text-white">Live Tone Adjustments</p>
              <SliderRow
                label="Brightness"
                value={effects.brightness}
                min={-50}
                max={50}
                formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
                onChange={(v) => onChange({ brightness: v })}
              />
              <SliderRow
                label="Contrast"
                value={effects.contrast}
                min={-50}
                max={50}
                formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
                onChange={(v) => onChange({ contrast: v })}
              />
              <SliderRow
                label="Saturation"
                value={effects.saturation}
                min={-50}
                max={50}
                formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
                onChange={(v) => onChange({ saturation: v })}
              />
              <SliderRow
                label="Warmth"
                value={effects.warmth}
                min={-50}
                max={50}
                formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
                onChange={(v) => onChange({ warmth: v })}
              />
            </div>
          </div>
        )}

        {tab === 'motion' && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-300 mb-2">Camera Motion</p>
              <div className="grid grid-cols-2 gap-2">
                {MOTION_PRESETS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ motion: m.id })}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                      effects.motion === m.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <SliderRow
              label="Motion Intensity"
              value={effects.motionIntensity}
              onChange={(v) => onChange({ motionIntensity: v })}
            />

            <div>
              <p className="text-xs font-medium text-slate-300 mb-2">Multi-Clip Transition</p>
              <div className="grid grid-cols-2 gap-2">
                {TRANSITIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onChange({ transition: tr.id })}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      effects.transition === tr.id
                        ? 'bg-white/14 text-white border border-white/25'
                        : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'livefx' && (
          <div className="space-y-4">
            {/* Live Walking Humans */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Live Walking Humans</p>
                {effects.liveHuman !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onChange({ liveHuman: 'none' })}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Turn Off
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {HUMAN_OPTIONS.map((human) => (
                  <button
                    key={human.id}
                    type="button"
                    onClick={() => onChange({ liveHuman: human.id })}
                    className={`min-h-[40px] px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                      effects.liveHuman === human.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {human.label}
                  </button>
                ))}
              </div>

              {effects.liveHuman !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['right', 'left'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => onChange({ humanDirection: dir })}
                        className={`min-h-[36px] rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                          effects.humanDirection === dir
                            ? 'bg-white/14 text-white border border-white/25'
                            : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                        }`}
                      >
                        Walk {dir}
                      </button>
                    ))}
                  </div>
                  <SliderRow
                    label="People Count"
                    value={effects.humanCount}
                    min={1}
                    max={6}
                    step={1}
                    suffix=""
                    onChange={(v) => onChange({ humanCount: v })}
                  />
                  <SliderRow
                    label="Person Size"
                    value={effects.humanScale}
                    min={50}
                    max={150}
                    step={5}
                    onChange={(v) => onChange({ humanScale: v })}
                  />
                  <SliderRow
                    label="Walk Speed"
                    value={effects.humanSpeed}
                    min={40}
                    max={200}
                    step={10}
                    onChange={(v) => onChange({ humanSpeed: v })}
                  />
                </div>
              )}
            </div>

            {/* Live Animated Animals */}
            <div className="pt-3 border-t border-white/8 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Live Animals</p>
                {effects.liveAnimal !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onChange({ liveAnimal: 'none' })}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Turn Off
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ANIMAL_OPTIONS.map((animal) => (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => onChange({ liveAnimal: animal.id })}
                    className={`min-h-[40px] px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                      effects.liveAnimal === animal.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {animal.label}
                  </button>
                ))}
              </div>

              {effects.liveAnimal !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['auto', 'right', 'left'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => onChange({ animalDirection: dir })}
                        className={`min-h-[36px] rounded-lg text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                          effects.animalDirection === dir
                            ? 'bg-white/14 text-white border border-white/25'
                            : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                        }`}
                      >
                        Dir: {dir}
                      </button>
                    ))}
                  </div>
                  <SliderRow
                    label="Animal Count"
                    value={effects.animalCount}
                    min={1}
                    max={12}
                    step={1}
                    suffix=""
                    onChange={(v) => onChange({ animalCount: v })}
                  />
                  <SliderRow
                    label="Animal Size"
                    value={effects.animalScale}
                    min={50}
                    max={150}
                    step={5}
                    onChange={(v) => onChange({ animalScale: v })}
                  />
                  <SliderRow
                    label="Movement Speed"
                    value={effects.animalSpeed}
                    min={40}
                    max={200}
                    step={10}
                    onChange={(v) => onChange({ animalSpeed: v })}
                  />
                </div>
              )}
            </div>

            {/* Live Interactive Effects */}
            <div className="pt-3 border-t border-white/8 space-y-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white">Live Video Effects</p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      mirrorKaleidoscope: !effects.mirrorKaleidoscope,
                    })
                  }
                  className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    effects.mirrorKaleidoscope
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                      : 'bg-[#0B0D12] text-slate-300 border border-white/10 hover:text-white'
                  }`}
                >
                  Mirror Symmetry: {effects.mirrorKaleidoscope ? 'On' : 'Off'}
                </button>
              </div>

              <SliderRow
                label="Audio Visualizer Bars"
                value={effects.audioVisualizer}
                onChange={(v) => onChange({ audioVisualizer: v })}
              />
              <SliderRow
                label="Beat Zoom Pulse"
                value={effects.beatPulse}
                onChange={(v) => onChange({ beatPulse: v })}
              />
              <SliderRow
                label="Glitch Pulse"
                value={effects.glitchPulse}
                onChange={(v) => onChange({ glitchPulse: v })}
              />
              <SliderRow
                label="Anaglyph 3D Split"
                value={effects.anaglyph3D}
                onChange={(v) => onChange({ anaglyph3D: v })}
              />
              <SliderRow
                label="Pixel Mosaic"
                value={effects.pixelMosaic}
                onChange={(v) => onChange({ pixelMosaic: v })}
              />
              <SliderRow
                label="Cinema Letterbox Bars"
                value={effects.cinemaBars}
                onChange={(v) => onChange({ cinemaBars: v })}
              />
            </div>

            {/* Atmosphere Particles */}
            <div className="pt-3 border-t border-white/8">
              <p className="text-xs font-semibold text-white mb-2">Atmosphere Particles</p>
              <div className="grid grid-cols-2 gap-1.5">
                {PARTICLE_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ particles: p.id })}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      effects.particles === p.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {effects.particles !== 'none' && (
                <div className="mt-3">
                  <SliderRow
                    label="Particle Density"
                    value={effects.particleDensity}
                    onChange={(v) => onChange({ particleDensity: v })}
                  />
                </div>
              )}
            </div>

            {/* Film & Optical Overlays */}
            <div className="pt-3 border-t border-white/8 space-y-3.5">
              <p className="text-xs font-semibold text-white">Optical & Retro</p>
              <SliderRow
                label="Light Leaks"
                value={effects.lightLeak}
                onChange={(v) => onChange({ lightLeak: v })}
              />
              <SliderRow
                label="Bloom Glow"
                value={effects.bloomGlow}
                onChange={(v) => onChange({ bloomGlow: v })}
              />
              <SliderRow
                label="Film Grain"
                value={effects.filmGrain}
                onChange={(v) => onChange({ filmGrain: v })}
              />
              <SliderRow
                label="Optical Vignette"
                value={effects.vignette}
                onChange={(v) => onChange({ vignette: v })}
              />
              <SliderRow
                label="Chromatic Prism"
                value={effects.chromaticAberration}
                onChange={(v) => onChange({ chromaticAberration: v })}
              />
              <SliderRow
                label="VHS Scanlines"
                value={effects.vhsScanlines}
                onChange={(v) => onChange({ vhsScanlines: v })}
              />
            </div>
          </div>
        )}

        {tab === 'color' && (
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Color Video Effects</p>
                {effects.colorEffect !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onChange({ colorEffect: 'none' })}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {COLOR_VIDEO_EFFECTS.map((ce) => (
                  <button
                    key={ce.id}
                    type="button"
                    onClick={() => onChange({ colorEffect: ce.id })}
                    className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                      effects.colorEffect === ce.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {ce.label}
                  </button>
                ))}
              </div>
              {effects.colorEffect !== 'none' && (
                <SliderRow
                  label="Color Effect Strength"
                  value={effects.colorEffectIntensity}
                  onChange={(v) => onChange({ colorEffectIntensity: v })}
                />
              )}
            </div>

            <div className="pt-3 border-t border-white/8 space-y-3">
              <p className="text-xs font-semibold text-white">Color Grade LUTs</p>
              <div className="grid grid-cols-2 gap-2">
                {COLOR_GRADES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChange({ colorGrade: g.id })}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                      effects.colorGrade === g.id
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:border-white/20'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              {effects.colorGrade !== 'natural' && (
                <SliderRow
                  label="Grade Strength"
                  value={effects.gradeIntensity}
                  onChange={(v) => onChange({ gradeIntensity: v })}
                />
              )}
            </div>
          </div>
        )}

        {tab === 'audio' && (
          <div className="space-y-4">
            {/* Custom Song Uploader inside Audio tab */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Music / Song Mix</p>
                {songTrack && (
                  <button
                    type="button"
                    onClick={() => onSetSongTrack(null)}
                    className="text-[11px] text-slate-400 hover:text-red-400 cursor-pointer"
                  >
                    Clear Song
                  </button>
                )}
              </div>

              <input
                ref={songInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                className="hidden"
                onChange={(e) => {
                  handleSongUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                disabled={songLoading}
                onClick={() => songInputRef.current?.click()}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#0B0D12] border border-white/10 hover:border-amber-500/50 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {songLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Loading Song…</span>
                  </>
                ) : (
                  <>
                    <Music className="w-4 h-4 text-amber-400" />
                    <span>{songTrack ? `Loaded: ${songTrack.name}` : 'Upload Song (MP3/WAV/M4A)'}</span>
                  </>
                )}
              </button>

              {songTrack && (
                <div className="space-y-2.5 pt-1">
                  <SliderRow
                    label="Song Volume"
                    value={songTrack.volume}
                    onChange={(v) => onUpdateSongTrack({ volume: v })}
                  />
                  {songTrack.durationSec > 2 && (
                    <SliderRow
                      label="Start Offset"
                      value={songTrack.startOffsetSec}
                      min={0}
                      max={Math.max(1, Math.floor(songTrack.durationSec - 1))}
                      step={1}
                      suffix="s"
                      onChange={(v) => onUpdateSongTrack({ startOffsetSec: v })}
                    />
                  )}
                </div>
              )}

              {songError && (
                <p className="text-xs text-red-400" role="alert">
                  {songError}
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-white/8">
              <p className="text-xs font-medium text-slate-300 mb-2">Active Soundtrack</p>
              <div className="grid grid-cols-2 gap-2">
                {songTrack && (
                  <button
                    type="button"
                    onClick={() => onChange({ ambientAudio: 'custom-song' })}
                    className={`col-span-2 min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors truncate cursor-pointer ${
                      effects.ambientAudio === 'custom-song'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                        : 'bg-[#0B0D12] text-slate-300 border border-white/8 hover:text-white'
                    }`}
                  >
                    Custom Song: {songTrack.name}
                  </button>
                )}
                {AUDIO_OPTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onChange({ ambientAudio: a.id })}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      effects.ambientAudio === a.id
                        ? 'bg-white/14 text-white border border-white/25'
                        : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/8 space-y-3.5">
              <p className="text-xs font-semibold text-white">Titles & Captions</p>
              <div>
                <label
                  htmlFor="title-overlay"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Title Overlay
                </label>
                <input
                  id="title-overlay"
                  type="text"
                  value={effects.titleText}
                  onChange={(e) => onChange({ titleText: e.target.value })}
                  placeholder="Optional headline text…"
                  maxLength={50}
                  className="w-full min-h-[44px] rounded-lg bg-[#0B0D12] border border-white/10 px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label
                  htmlFor="subtitle-overlay"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Subtitle
                </label>
                <input
                  id="subtitle-overlay"
                  type="text"
                  value={effects.subtitleText}
                  onChange={(e) => onChange({ subtitleText: e.target.value })}
                  placeholder="Optional caption…"
                  maxLength={70}
                  className="w-full min-h-[44px] rounded-lg bg-[#0B0D12] border border-white/10 px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-2">Placement</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['top', 'center', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => onChange({ titlePosition: pos })}
                      className={`min-h-[40px] rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                        effects.titlePosition === pos
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                          : 'bg-[#0B0D12] text-slate-400 border border-white/8 hover:text-white'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
