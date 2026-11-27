import { useEffect, useRef, useState } from 'react';
import { Film, ImagePlus, Sliders, Video } from 'lucide-react';
import { Header, WorkspaceSection } from './components/Header';
import { MediaPanel, YouTubePresetId } from './components/MediaPanel';
import { VideoPreviewStage } from './components/VideoPreviewStage';
import { EffectsPanel, InspectorTab } from './components/EffectsPanel';
import { ExportsPanel } from './components/ExportsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { STARTER_PHOTOS } from './data/samplePhotos';
import { ExportProgress, exportVideoFile } from './engine/videoRenderer';
import {
  ColorGrade,
  DEFAULT_EFFECTS,
  DEFAULT_PROJECT_SETTINGS,
  ExportedVideo,
  MotionPreset,
  ParticleType,
  PhotoAsset,
  SongTrack,
  VideoEffectsConfig,
  VideoProjectSettings,
} from './types/studio';

type MobileTab = 'stage' | 'media' | 'effects' | 'exports';

export default function App() {
  const [library, setLibrary] = useState<PhotoAsset[]>(STARTER_PHOTOS);
  const [sequenceIds, setSequenceIds] = useState<string[]>([STARTER_PHOTOS[0].id]);
  const [settings, setSettings] = useState<VideoProjectSettings>(DEFAULT_PROJECT_SETTINGS);
  const [effects, setEffects] = useState<VideoEffectsConfig>(DEFAULT_EFFECTS);
  const [songTrack, setSongTrack] = useState<SongTrack | null>(null);
  const [exportsList, setExportsList] = useState<ExportedVideo[]>([]);

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('studio');
  const [mobileTab, setMobileTab] = useState<MobileTab>('stage');
  const [requestedTab, setRequestedTab] = useState<{ tab: InspectorTab; nonce: number } | null>(
    null
  );

  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const desktopEffectsRef = useRef<HTMLElement | null>(null);

  const sequencePhotos = sequenceIds
    .map((id) => library.find((p) => p.id === id))
    .filter((p): p is PhotoAsset => Boolean(p));

  const songTrackRef = useRef<SongTrack | null>(null);
  songTrackRef.current = songTrack;
  useEffect(() => {
    return () => {
      if (songTrackRef.current?.dataUrl) {
        URL.revokeObjectURL(songTrackRef.current.dataUrl);
      }
    };
  }, []);

  const handleSelectSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    if (section === 'generate') setMobileTab('media');
    else if (section === 'effects') setMobileTab('effects');
    else if (section === 'exports') setMobileTab('exports');
    else setMobileTab('stage');
  };

  const handleOpenVideoEditor = (tab: 'editor' | 'color' | 'livefx' = 'editor') => {
    setRequestedTab({ tab, nonce: Date.now() });
    setActiveSection('effects');
    setMobileTab('effects');
    desktopEffectsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleSetSongTrack = (nextTrack: SongTrack | null) => {
    setSongTrack((prev) => {
      if (prev?.dataUrl && prev.dataUrl !== nextTrack?.dataUrl) {
        URL.revokeObjectURL(prev.dataUrl);
      }
      return nextTrack;
    });
    if (nextTrack) {
      setEffects((prev) => ({
        ...prev,
        ambientAudio: 'custom-song',
        audioVisualizer: prev.audioVisualizer === 0 ? 55 : prev.audioVisualizer,
      }));
    } else {
      setEffects((prev) => ({
        ...prev,
        ambientAudio: prev.ambientAudio === 'custom-song' ? 'warm-pad' : prev.ambientAudio,
      }));
    }
  };

  const handleUpdateSongTrack = (patch: Partial<Pick<SongTrack, 'volume' | 'startOffsetSec'>>) => {
    setSongTrack((prev) => (prev ? { ...prev, ...patch } : null));
  };

  const handleApplyYouTubePreset = (presetId: YouTubePresetId) => {
    switch (presetId) {
      case 'youtube-16x9':
        setSettings((prev) => ({
          ...prev,
          aspectRatio: '16:9',
          quality: '1080p',
          fps: 30,
          durationSeconds: Math.max(prev.durationSeconds, 15),
        }));
        setEffects((prev) => ({
          ...prev,
          motion: 'ken-burns-in',
          motionIntensity: 68,
          colorGrade: 'cinema-teal',
          gradeIntensity: 70,
          cinemaBars: 45,
          bloomGlow: 20,
          vignette: 32,
          transition: 'crossfade',
        }));
        break;
      case 'youtube-shorts':
        setSettings((prev) => ({
          ...prev,
          aspectRatio: '9:16',
          quality: '1080p',
          fps: 30,
          durationSeconds: Math.min(60, Math.max(15, prev.durationSeconds)),
        }));
        setEffects((prev) => ({
          ...prev,
          motion: 'zoom-pulse',
          motionIntensity: 78,
          colorGrade: 'vivid',
          gradeIntensity: 80,
          beatPulse: 65,
          audioVisualizer: 55,
          cinemaBars: 0,
          transition: 'flash',
        }));
        break;
      case 'music-visualizer':
        setSettings((prev) => ({
          ...prev,
          aspectRatio: '16:9',
          quality: '1080p',
          fps: 30,
        }));
        setEffects((prev) => ({
          ...prev,
          motion: 'drift-float',
          motionIntensity: 72,
          particles: 'starlight',
          particleDensity: 60,
          audioVisualizer: 80,
          beatPulse: 75,
          lightLeak: 35,
          bloomGlow: 32,
          ambientAudio: songTrack ? 'custom-song' : 'lofi-beat',
        }));
        break;
      case 'cinema-montage':
        setSettings((prev) => ({
          ...prev,
          aspectRatio: '16:9',
          quality: '1080p',
          fps: 24,
        }));
        setEffects((prev) => ({
          ...prev,
          motion: 'cinematic-tilt',
          motionIntensity: 62,
          colorGrade: 'dusk-amber',
          gradeIntensity: 78,
          cinemaBars: 90,
          filmGrain: 26,
          vignette: 45,
          particles: 'dust',
          particleDensity: 45,
          ambientAudio: songTrack ? 'custom-song' : 'cinema-swell',
          transition: 'dip-black',
        }));
        break;
    }
  };

  const handleAddPhotoToLibrary = (photo: PhotoAsset, addToSequence = true) => {
    setLibrary((prev) => [photo, ...prev]);
    if (addToSequence) {
      setSequenceIds((prev) => {
        if (prev.length === 1 && prev[0] === STARTER_PHOTOS[0].id && photo.source !== 'sample') {
          return [photo.id];
        }
        return prev.includes(photo.id) ? prev : [...prev.slice(0, 7), photo.id];
      });
    }
  };

  const handleToggleInSequence = (id: string) => {
    setSequenceIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 8) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleMoveSequence = (id: string, dir: 'up' | 'down') => {
    setSequenceIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleRemoveFromLibrary = (id: string) => {
    setLibrary((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.dataUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.dataUrl);
      }
      return prev.filter((p) => p.id !== id);
    });
    setSequenceIds((prev) => {
      const filtered = prev.filter((item) => item !== id);
      return filtered.length > 0 ? filtered : [STARTER_PHOTOS[0].id];
    });
  };

  const handleUpdateSettings = (patch: Partial<VideoProjectSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateEffects = (patch: Partial<VideoEffectsConfig>) => {
    setEffects((prev) => ({ ...prev, ...patch }));
  };

  const handleApplySuggestions = (suggestions: {
    motion?: string;
    colorGrade?: string;
    particles?: string;
  }) => {
    setEffects((prev) => ({
      ...prev,
      motion: (suggestions.motion as MotionPreset) || prev.motion,
      colorGrade: (suggestions.colorGrade as ColorGrade) || prev.colorGrade,
      particles: (suggestions.particles as ParticleType) || prev.particles,
    }));
  };

  const handleExportVideo = async () => {
    if (sequencePhotos.length === 0 || exportProgress) return;
    setExportError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await exportVideoFile(
        sequencePhotos,
        settings,
        effects,
        (progress) => setExportProgress(progress),
        controller.signal,
        songTrack
      );

      const url = URL.createObjectURL(result.blob);
      const baseTitle =
        effects.titleText.trim() ||
        sequencePhotos[0]?.name ||
        'ED Multi Editor Video';

      const newExport: ExportedVideo = {
        id: `exp-${Date.now()}`,
        title: baseTitle,
        url,
        mimeType: result.mimeType,
        extension: result.extension,
        sizeBytes: result.blob.size,
        durationSeconds: settings.durationSeconds,
        aspectRatio: settings.aspectRatio,
        createdAt: Date.now(),
        thumbnailUrl: sequencePhotos[0]?.kind === 'video' ? '' : sequencePhotos[0]?.dataUrl || '',
      };

      setExportsList((prev) => [newExport, ...prev]);
      setActiveSection('exports');
      setMobileTab('exports');
    } catch (err) {
      if (err instanceof Error && err.message !== 'Export cancelled.') {
        setExportError(err.message);
      }
    } finally {
      setExportProgress(null);
      abortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortRef.current?.abort();
  };

  const handleDeleteExport = (id: string) => {
    setExportsList((prev) => {
      const target = prev.find((v) => v.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((v) => v.id !== id);
    });
  };

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#F8FAFC] flex flex-col">
      <Header
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        exportCount={exportsList.length}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4 lg:py-6 pb-20 lg:pb-8">
        {exportError && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-red-500/12 border border-red-500/30 px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-3"
          >
            <span>{exportError}</span>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="text-red-300 hover:text-white font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeSection === 'exports' ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-white">
                  Rendered Videos
                </h1>
                <p className="text-sm text-slate-400 mt-0.5">
                  Save MP4 or WebM videos directly or bundle multiple renders into a ZIP archive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectSection('studio')}
                className="min-h-[44px] px-4 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Back to Studio
              </button>
            </div>
            <ExportsPanel
              exportsList={exportsList}
              onDeleteExport={handleDeleteExport}
            />
          </section>
        ) : (
          <>
            {/* Desktop 3-Column Studio Workspace */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
              <aside className="col-span-3 max-h-[calc(100vh-7.5rem)] overflow-y-auto pr-1">
                <MediaPanel
                  library={library}
                  sequenceIds={sequenceIds}
                  aspectRatio={settings.aspectRatio}
                  songTrack={songTrack}
                  onSetSongTrack={handleSetSongTrack}
                  onUpdateSongTrack={handleUpdateSongTrack}
                  onAddPhotoToLibrary={handleAddPhotoToLibrary}
                  onToggleInSequence={handleToggleInSequence}
                  onMoveSequence={handleMoveSequence}
                  onRemoveFromLibrary={handleRemoveFromLibrary}
                  onApplySuggestions={handleApplySuggestions}
                  onApplyYouTubePreset={handleApplyYouTubePreset}
                  focusGenerator={activeSection === 'generate'}
                />
              </aside>

              <section className="col-span-5 xl:col-span-6">
                <VideoPreviewStage
                  photos={sequencePhotos}
                  settings={settings}
                  effects={effects}
                  songTrack={songTrack}
                  onUpdateSettings={handleUpdateSettings}
                  onApplyEffectsPatch={handleUpdateEffects}
                  onOpenVideoEditor={handleOpenVideoEditor}
                  onMoveSequence={handleMoveSequence}
                  onRemoveFromSequence={handleToggleInSequence}
                  onExportVideo={handleExportVideo}
                  onCancelExport={handleCancelExport}
                  exportProgress={exportProgress}
                />
              </section>

              <aside
                ref={desktopEffectsRef}
                className={`col-span-4 xl:col-span-3 max-h-[calc(100vh-7.5rem)] overflow-y-auto pl-1 ${
                  activeSection === 'effects' ? 'ring-1 ring-amber-500/40 rounded-xl p-1' : ''
                }`}
              >
                <EffectsPanel
                  effects={effects}
                  onChange={handleUpdateEffects}
                  onReset={() =>
                    setEffects({
                      ...DEFAULT_EFFECTS,
                      ambientAudio: songTrack ? 'custom-song' : DEFAULT_EFFECTS.ambientAudio,
                    })
                  }
                  activePhoto={sequencePhotos[0]}
                  durationSeconds={settings.durationSeconds}
                  songTrack={songTrack}
                  onSetSongTrack={handleSetSongTrack}
                  onUpdateSongTrack={handleUpdateSongTrack}
                  requestedTab={requestedTab}
                />
              </aside>
            </div>

            {/* Mobile / Android Touch-First Workspace */}
            <div className="lg:hidden space-y-4">
              {mobileTab === 'stage' && (
                <VideoPreviewStage
                  photos={sequencePhotos}
                  settings={settings}
                  effects={effects}
                  songTrack={songTrack}
                  onUpdateSettings={handleUpdateSettings}
                  onApplyEffectsPatch={handleUpdateEffects}
                  onOpenVideoEditor={handleOpenVideoEditor}
                  onMoveSequence={handleMoveSequence}
                  onRemoveFromSequence={handleToggleInSequence}
                  onExportVideo={handleExportVideo}
                  onCancelExport={handleCancelExport}
                  exportProgress={exportProgress}
                />
              )}

              {mobileTab === 'media' && (
                <MediaPanel
                  library={library}
                  sequenceIds={sequenceIds}
                  aspectRatio={settings.aspectRatio}
                  songTrack={songTrack}
                  onSetSongTrack={handleSetSongTrack}
                  onUpdateSongTrack={handleUpdateSongTrack}
                  onAddPhotoToLibrary={handleAddPhotoToLibrary}
                  onToggleInSequence={handleToggleInSequence}
                  onMoveSequence={handleMoveSequence}
                  onRemoveFromLibrary={handleRemoveFromLibrary}
                  onApplySuggestions={handleApplySuggestions}
                  onApplyYouTubePreset={handleApplyYouTubePreset}
                />
              )}

              {mobileTab === 'effects' && (
                <div className="space-y-4">
                  <VideoPreviewStage
                    photos={sequencePhotos}
                    settings={settings}
                    effects={effects}
                    songTrack={songTrack}
                    onUpdateSettings={handleUpdateSettings}
                    onApplyEffectsPatch={handleUpdateEffects}
                    onOpenVideoEditor={handleOpenVideoEditor}
                    onMoveSequence={handleMoveSequence}
                    onRemoveFromSequence={handleToggleInSequence}
                    onExportVideo={handleExportVideo}
                    onCancelExport={handleCancelExport}
                    exportProgress={exportProgress}
                  />
                  <EffectsPanel
                    effects={effects}
                    onChange={handleUpdateEffects}
                    onReset={() =>
                      setEffects({
                        ...DEFAULT_EFFECTS,
                        ambientAudio: songTrack ? 'custom-song' : DEFAULT_EFFECTS.ambientAudio,
                      })
                    }
                    activePhoto={sequencePhotos[0]}
                    durationSeconds={settings.durationSeconds}
                    songTrack={songTrack}
                    onSetSongTrack={handleSetSongTrack}
                    onUpdateSongTrack={handleUpdateSongTrack}
                    requestedTab={requestedTab}
                  />
                </div>
              )}

              {mobileTab === 'exports' && (
                <ExportsPanel
                  exportsList={exportsList}
                  onDeleteExport={handleDeleteExport}
                />
              )}
            </div>
          </>
        )}
      </main>

      {/* Mobile / Android Thumb-Zone Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Studio Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0D12]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          {(
            [
              { id: 'stage', label: 'Studio', icon: Video },
              { id: 'media', label: 'Media', icon: ImagePlus },
              { id: 'effects', label: 'Editor & FX', icon: Sliders },
              {
                id: 'exports',
                label: exportsList.length > 0 ? `Saved (${exportsList.length})` : 'Saved',
                icon: Film,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive =
              activeSection === 'exports'
                ? item.id === 'exports'
                : mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'exports') {
                    setActiveSection('exports');
                  } else {
                    setActiveSection('studio');
                    setMobileTab(item.id);
                  }
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
