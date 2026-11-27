import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  ImagePlus,
  Loader2,
  Music,
  Plus,
  Square,
  Trash2,
  Upload,
  Wand2,
  Youtube,
} from 'lucide-react';
import { AspectRatio, PhotoAsset, SongTrack } from '../types/studio';
import { fileToPhotoAsset } from '../data/samplePhotos';
import { decodeSongFile } from '../engine/audioSynth';
import {
  generateOfflineProceduralPhoto,
  rasterizeSvgToPhotoAsset,
} from '../engine/photoSynthesizer';

export type YouTubePresetId =
  | 'youtube-16x9'
  | 'youtube-shorts'
  | 'music-visualizer'
  | 'cinema-montage';

interface MediaPanelProps {
  library: PhotoAsset[];
  sequenceIds: string[];
  aspectRatio: AspectRatio;
  songTrack: SongTrack | null;
  onSetSongTrack: (track: SongTrack | null) => void;
  onUpdateSongTrack: (patch: Partial<Pick<SongTrack, 'volume' | 'startOffsetSec'>>) => void;
  onAddPhotoToLibrary: (photo: PhotoAsset, addToSequence?: boolean) => void;
  onToggleInSequence: (id: string) => void;
  onMoveSequence: (id: string, dir: 'up' | 'down') => void;
  onRemoveFromLibrary: (id: string) => void;
  onApplySuggestions?: (suggestions: {
    motion?: string;
    colorGrade?: string;
    particles?: string;
  }) => void;
  onApplyYouTubePreset: (presetId: YouTubePresetId) => void;
  focusGenerator?: boolean;
}

const QUICK_PROMPTS = [
  'Golden canyon river at twilight with mist rising',
  'Bioluminescent ocean waves under starry night sky',
  'Snowy Nordic cabin glowing warmly in pine forest',
  'Minimalist desert sand dunes under copper sunset',
];

const ART_STYLES = [
  'Cinematic Atmospheric',
  'Editorial Landscape',
  'Dreamy Watercolor Light',
  'Nocturne Architectural',
];

const YOUTUBE_PRESETS: Array<{ id: YouTubePresetId; label: string; meta: string }> = [
  { id: 'youtube-16x9', label: 'YouTube 16:9', meta: '1080p · Cinema' },
  { id: 'youtube-shorts', label: 'YT Shorts 9:16', meta: 'Vertical · Pulse' },
  { id: 'music-visualizer', label: 'Music Video', meta: 'Beat + Bars' },
  { id: 'cinema-montage', label: 'Cinema Reel', meta: 'Letterbox · Teal' },
];

function formatAudioDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MediaPanel: React.FC<MediaPanelProps> = ({
  library,
  sequenceIds,
  aspectRatio,
  songTrack,
  onSetSongTrack,
  onUpdateSongTrack,
  onAddPhotoToLibrary,
  onToggleInSequence,
  onMoveSequence,
  onRemoveFromLibrary,
  onApplySuggestions,
  onApplyYouTubePreset,
  focusGenerator = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const songInputRef = useRef<HTMLInputElement | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);

  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(ART_STYLES[0]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [songLoading, setSongLoading] = useState(false);
  const [songError, setSongError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setGenError(null);
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) continue;
      try {
        const asset = await fileToPhotoAsset(file);
        onAddPhotoToLibrary(asset, true);
      } catch (err) {
        setGenError(err instanceof Error ? err.message : 'Failed to load media file.');
      }
    }
  };

  const handleSongFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setSongError(null);
    setSongLoading(true);
    try {
      const decoded = await decodeSongFile(file);
      onSetSongTrack(decoded);
    } catch (err) {
      setSongError(
        err instanceof Error
          ? err.message
          : 'Could not decode audio file. Try MP3, WAV, M4A, or OGG.'
      );
    } finally {
      setSongLoading(false);
    }
  };

  const handleStopGenerate = () => {
    genAbortRef.current?.abort();
  };

  const handleGeneratePhoto = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isGenerating) return;

    const controller = new AbortController();
    genAbortRef.current = controller;
    setIsGenerating(true);
    setGenError(null);

    try {
      if (!navigator.onLine) {
        const offlinePhoto = generateOfflineProceduralPhoto(trimmed, aspectRatio);
        onAddPhotoToLibrary(offlinePhoto, true);
        setPrompt('');
        return;
      }

      const resp = await fetch('/api/ai/generate-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: trimmed,
          style,
          aspectRatio,
        }),
      });

      const raw = await resp.text();
      let data: {
        error?: string;
        svgMarkup?: string;
        title?: string;
        width?: number;
        height?: number;
        suggestedMotion?: string;
        suggestedColorGrade?: string;
        suggestedParticles?: string;
      } = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(
          resp.ok
            ? 'Received an invalid response from the photo service.'
            : `Photo service unavailable (HTTP ${resp.status}). You can create locally instead.`
        );
      }

      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate photo.');
      }

      if (!data.svgMarkup) {
        throw new Error('Photo service returned empty artwork.');
      }

      if (controller.signal.aborted) return;

      const photo = await rasterizeSvgToPhotoAsset(
        data.svgMarkup,
        data.title || trimmed,
        data.width || 1600,
        data.height || 900
      );

      if (controller.signal.aborted) return;

      onAddPhotoToLibrary(photo, true);
      onApplySuggestions?.({
        motion: data.suggestedMotion,
        colorGrade: data.suggestedColorGrade,
        particles: data.suggestedParticles,
      });
      setPrompt('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setGenError(err instanceof Error ? err.message : 'Photo generation failed.');
    } finally {
      genAbortRef.current = null;
      setIsGenerating(false);
    }
  };

  const sequencePhotos = sequenceIds
    .map((id) => library.find((p) => p.id === id))
    .filter((p): p is PhotoAsset => Boolean(p));

  return (
    <div className="flex flex-col gap-4">
      {/* YouTube AI Quick Presets */}
      <section className="rounded-xl bg-[#131720] border border-white/8 p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
            <Youtube className="w-4 h-4 text-amber-400 shrink-0" />
            <span>YouTube AI Presets</span>
          </h2>
          <span className="text-[11px] text-slate-400">1-click setup</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {YOUTUBE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyYouTubePreset(preset.id)}
              className="min-h-[44px] px-2.5 py-2 rounded-lg bg-[#0B0D12] border border-white/8 hover:border-amber-500/50 text-left transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-white truncate">{preset.label}</div>
              <div className="text-[10px] text-slate-400 truncate">{preset.meta}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Built-in AI Photo Generator */}
      <section
        className={`rounded-xl bg-[#131720] border p-4 transition-colors ${
          focusGenerator ? 'border-amber-500/60' : 'border-white/8'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-white">Generate Photo</h2>
          <span className="text-xs text-slate-400 font-mono-num">{aspectRatio}</span>
        </div>

        <form onSubmit={handleGeneratePhoto} className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe a scene to create (e.g. misty mountain lake at dawn)..."
            rows={2}
            maxLength={400}
            className="w-full rounded-lg bg-[#0B0D12] border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500 resize-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(q)}
                className="text-[11px] text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-md px-2.5 py-1.5 transition-colors text-left cursor-pointer"
              >
                {q.split(' ').slice(0, 3).join(' ')}…
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              aria-label="Artwork style"
              className="flex-1 min-w-0 min-h-[44px] rounded-lg bg-[#0B0D12] border border-white/10 px-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            >
              {ART_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {isGenerating ? (
              <button
                type="button"
                onClick={handleStopGenerate}
                className="min-h-[44px] px-3.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-semibold hover:bg-red-500/30 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!prompt.trim()}
                className="min-h-[44px] px-4 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>Generate</span>
              </button>
            )}
          </div>
        </form>

        {genError && (
          <div className="mt-2.5 space-y-2" role="alert">
            <p className="text-xs text-red-400 leading-relaxed">{genError}</p>
            {prompt.trim() && (
              <button
                type="button"
                onClick={() => {
                  const localPhoto = generateOfflineProceduralPhoto(prompt.trim(), aspectRatio);
                  onAddPhotoToLibrary(localPhoto, true);
                  setGenError(null);
                  setPrompt('');
                }}
                className="min-h-[36px] px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Create Locally Instead
              </button>
            )}
          </div>
        )}
      </section>

      {/* Song / Music Track Uploader */}
      <section className="rounded-xl bg-[#131720] border border-white/8 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
            <Music className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Song Track</span>
          </h2>
          {songTrack && (
            <button
              type="button"
              onClick={() => onSetSongTrack(null)}
              className="text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>

        <input
          ref={songInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
          className="hidden"
          onChange={(e) => {
            handleSongFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {songTrack ? (
          <div className="rounded-lg bg-[#0B0D12] border border-white/8 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-white truncate">{songTrack.name}</p>
              <span className="text-[11px] font-mono-num text-amber-400 shrink-0">
                {formatAudioDuration(songTrack.durationSec)}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Song Volume</span>
                <span className="font-mono-num text-slate-300">{songTrack.volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={songTrack.volume}
                onChange={(e) =>
                  onUpdateSongTrack({ volume: parseInt(e.target.value, 10) })
                }
                aria-label="Song volume"
                className="studio-slider w-full"
              />
            </div>

            {songTrack.durationSec > 2 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Start Offset</span>
                  <span className="font-mono-num text-slate-300">
                    {formatAudioDuration(songTrack.startOffsetSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(songTrack.durationSec - 1))}
                  step={1}
                  value={songTrack.startOffsetSec}
                  onChange={(e) =>
                    onUpdateSongTrack({ startOffsetSec: parseInt(e.target.value, 10) })
                  }
                  aria-label="Song start offset"
                  className="studio-slider w-full"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => songInputRef.current?.click()}
              className="w-full min-h-[38px] rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              Replace Song File
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={songLoading}
            onClick={() => songInputRef.current?.click()}
            className="w-full min-h-[44px] rounded-lg border border-dashed border-white/15 hover:border-amber-500/60 bg-[#0B0D12]/80 px-3 flex items-center justify-center gap-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
          >
            {songLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>Decoding Song…</span>
              </>
            ) : (
              <>
                <Music className="w-4 h-4 text-amber-400" />
                <span>Add Song (MP3, WAV, M4A)</span>
              </>
            )}
          </button>
        )}

        {songError && (
          <p className="text-xs text-red-400 leading-relaxed" role="alert">
            {songError}
          </p>
        )}
      </section>

      {/* Upload Photos & Video Clips from PC or Android */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed p-3.5 transition-colors ${
          isDragging
            ? 'border-amber-500 bg-amber-500/10'
            : 'border-white/12 bg-[#131720]/60 hover:border-white/25'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[44px] flex items-center justify-center gap-2.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
        >
          <Upload className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Upload Photos or Video Clips</span>
        </button>
      </section>

      {/* Active Timeline Sequence */}
      <section className="rounded-xl bg-[#131720] border border-white/8 p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-white">Timeline Clips</h2>
          <span className="text-xs text-slate-400 font-mono-num">
            {sequencePhotos.length} selected
          </span>
        </div>

        {sequencePhotos.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            Select at least one photo or clip below to build your video.
          </p>
        ) : (
          <div className="space-y-2">
            {sequencePhotos.map((photo, index) => (
              <div
                key={photo.id}
                className="flex items-center gap-2.5 rounded-lg bg-[#0B0D12] border border-white/8 p-2"
              >
                <span className="text-xs font-mono-num text-slate-500 w-4 text-center shrink-0">
                  {index + 1}
                </span>
                {photo.kind === 'video' ? (
                  <div className="w-12 h-9 rounded bg-slate-900 shrink-0 flex items-center justify-center border border-white/10">
                    <Film className="w-4 h-4 text-amber-400" />
                  </div>
                ) : (
                  <img
                    src={photo.dataUrl}
                    alt={photo.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-9 rounded object-cover bg-slate-900 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-white truncate">{photo.name}</p>
                  <p className="text-[11px] text-slate-400 font-mono-num">
                    {photo.kind === 'video'
                      ? `Video · ${Math.round(photo.videoDurationSec || 0)}s`
                      : `${photo.width}×${photo.height}`}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {sequencePhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMoveSequence(photo.id, 'up')}
                        className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                        aria-label="Move clip earlier"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === sequencePhotos.length - 1}
                        onClick={() => onMoveSequence(photo.id, 'down')}
                        className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                        aria-label="Move clip later"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleInSequence(photo.id)}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded text-slate-400 hover:text-red-400 cursor-pointer"
                    aria-label={`Remove ${photo.name} from timeline`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Media Library */}
      <section className="rounded-xl bg-[#131720] border border-white/8 p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-white">Media Library</h2>
          <span className="text-xs text-slate-400 font-mono-num">{library.length} items</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {library.map((photo) => {
            const inTimeline = sequenceIds.includes(photo.id);
            return (
              <div
                key={photo.id}
                className={`group relative rounded-lg overflow-hidden border transition-colors bg-[#0B0D12] ${
                  inTimeline ? 'border-amber-500/80' : 'border-white/8 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleInSequence(photo.id)}
                  className="w-full text-left cursor-pointer block"
                >
                  <div className="aspect-[4/3] bg-slate-900 relative overflow-hidden">
                    {photo.kind === 'video' ? (
                      <video
                        src={photo.dataUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                    <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-white truncate">
                        {photo.name}
                      </span>
                      {inTimeline ? (
                        <span className="text-[10px] font-semibold text-amber-400 shrink-0">
                          Active
                        </span>
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
                {photo.source !== 'sample' && (
                  <button
                    type="button"
                    onClick={() => onRemoveFromLibrary(photo.id)}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-black/70 text-slate-300 hover:text-red-300 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                    aria-label={`Delete ${photo.name}`}
                  >
                    <ImagePlus className="w-3.5 h-3.5 rotate-45" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
