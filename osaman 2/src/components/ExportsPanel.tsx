import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Download,
  Film,
  Loader2,
  Share2,
  Square,
  Trash2,
} from 'lucide-react';
import { ExportedVideo } from '../types/studio';
import { exportVideosAsZip } from '../engine/videoRenderer';

interface ExportsPanelProps {
  exportsList: ExportedVideo[];
  onDeleteExport: (id: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ExportsPanel: React.FC<ExportsPanelProps> = ({ exportsList, onDeleteExport }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  const validSelectedIds = useMemo(() => {
    const validSet = new Set(exportsList.map((v) => v.id));
    return selectedIds.filter((id) => validSet.has(id));
  }, [exportsList, selectedIds]);

  const selectedVideos = useMemo(
    () => exportsList.filter((v) => validSelectedIds.includes(v.id)),
    [exportsList, validSelectedIds]
  );

  const totalSelectedBytes = useMemo(
    () => selectedVideos.reduce((acc, v) => acc + v.sizeBytes, 0),
    [selectedVideos]
  );

  const allSelected =
    exportsList.length > 0 && validSelectedIds.length === exportsList.length;

  const toggleSelect = (id: string) => {
    setZipError(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    setZipError(null);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(exportsList.map((v) => v.id));
    }
  };

  const handleDownload = (video: ExportedVideo) => {
    const a = document.createElement('a');
    a.href = video.url;
    a.download = `${video.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'ed-multi-editor'}-${video.durationSeconds}s.${video.extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadZip = async () => {
    if (selectedVideos.length === 0 || isZipping) return;
    setIsZipping(true);
    setZipError(null);
    setZipProgress({ done: 0, total: selectedVideos.length });

    try {
      const zipBlob = await exportVideosAsZip(selectedVideos, (done, total) => {
        setZipProgress({ done, total });
      });
      const zipUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = zipUrl;
      a.download = `ed-multi-editor-videos-${selectedVideos.length}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(zipUrl), 10000);
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setIsZipping(false);
      setZipProgress(null);
    }
  };

  const handleShare = async (video: ExportedVideo) => {
    if (!navigator.share) {
      handleDownload(video);
      return;
    }
    try {
      const resp = await fetch(video.url);
      const blob = await resp.blob();
      const file = new File([blob], `ed-multi-editor-${video.durationSeconds}s.${video.extension}`, {
        type: video.mimeType,
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: video.title,
          text: `Created with ED Multi Editor (${video.durationSeconds}s)`,
          files: [file],
        });
      } else {
        handleDownload(video);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  if (exportsList.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-white/10 rounded-xl bg-[#131720]/50">
        <Film className="w-8 h-8 text-slate-500 mb-3" />
        <h3 className="text-base font-semibold text-white">No rendered videos yet</h3>
        <p className="mt-1.5 text-sm text-slate-400 max-w-sm">
          Choose a duration between 1s and 60s, dial in your motion and visual effects, and click Render Video to save an MP4 or WebM file.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Batch Selection & ZIP Export Bar */}
      <div className="rounded-xl bg-[#131720] border border-white/8 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#0B0D12] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {allSelected ? (
              <CheckSquare className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span>{allSelected ? 'Deselect All' : 'Select All'}</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-num">
            <span>
              {validSelectedIds.length} of {exportsList.length} selected
            </span>
            {validSelectedIds.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(totalSelectedBytes)}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={validSelectedIds.length === 0 || isZipping}
          onClick={handleDownloadZip}
          className="min-h-[44px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isZipping ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                {zipProgress
                  ? `Packing ${zipProgress.done}/${zipProgress.total}…`
                  : 'Packing ZIP…'}
              </span>
            </>
          ) : (
            <>
              <Archive className="w-4 h-4 shrink-0" />
              <span>
                {validSelectedIds.length > 0
                  ? `Download ZIP (${validSelectedIds.length})`
                  : 'Download ZIP'}
              </span>
            </>
          )}
        </button>
      </div>

      {zipError && (
        <p className="text-xs text-red-400" role="alert">
          {zipError}
        </p>
      )}

      {/* Rendered Videos Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {exportsList.map((video) => {
          const isSelected = validSelectedIds.includes(video.id);
          return (
            <div
              key={video.id}
              className={`rounded-xl bg-[#131720] border overflow-hidden flex flex-col transition-colors ${
                isSelected ? 'border-amber-500/75' : 'border-white/8'
              }`}
            >
              <div className="bg-black aspect-video relative">
                <video
                  src={video.url}
                  poster={video.thumbnailUrl || undefined}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => toggleSelect(video.id)}
                  aria-pressed={isSelected}
                  aria-label={isSelected ? `Deselect ${video.title}` : `Select ${video.title} for ZIP`}
                  className={`absolute top-2.5 left-2.5 min-h-[40px] min-w-[40px] px-2.5 rounded-lg border backdrop-blur-md inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-black/65 border-white/20 text-white hover:bg-black/80'
                  }`}
                >
                  {isSelected ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isSelected ? 'Selected' : 'Select'}</span>
                </button>
              </div>

              <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white truncate">{video.title}</h3>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-400 font-mono-num">
                    <span>{formatDuration(video.durationSeconds)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{video.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(video.sizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase">{video.extension}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownload(video)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Save Video</span>
                  </button>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button
                      type="button"
                      onClick={() => handleShare(video)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors cursor-pointer"
                      aria-label="Share video"
                      title="Share video"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteExport(video.id)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-white/6 hover:bg-red-500/20 text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
                    aria-label="Delete exported video"
                    title="Remove from list"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
