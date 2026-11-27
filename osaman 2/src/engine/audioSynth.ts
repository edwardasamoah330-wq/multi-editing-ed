import { AmbientAudioType, SongTrack } from '../types/studio';

export async function decodeSongFile(file: File): Promise<SongTrack> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const step = Math.max(1, Math.floor(sampleRate / 20)); // 20 Hz envelope
    const envelope: number[] = [];
    let maxVal = 0.001;

    for (let i = 0; i < channelData.length; i += step) {
      let sum = 0;
      const end = Math.min(channelData.length, i + step);
      for (let j = i; j < end; j++) {
        sum += Math.abs(channelData[j]);
      }
      const avg = sum / Math.max(1, end - i);
      if (avg > maxVal) maxVal = avg;
      envelope.push(avg);
    }

    const normalized = envelope.map((v) => Math.min(1, v / maxVal));
    const objectUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Song';

    return {
      id: `song-${Date.now()}`,
      name: cleanName.slice(0, 48),
      dataUrl: objectUrl,
      durationSec: audioBuffer.duration,
      volume: 85,
      startOffsetSec: 0,
      buffer: audioBuffer,
      energyEnvelope: normalized,
    };
  } finally {
    try {
      await ctx.close();
    } catch {}
  }
}

export function sampleSongEnergy(
  timeSec: number,
  audioType: AmbientAudioType,
  songTrack: SongTrack | null
): number {
  if (audioType === 'none') return 0;
  if (audioType === 'custom-song' && songTrack && songTrack.energyEnvelope.length > 0) {
    const songDur = Math.max(0.5, songTrack.durationSec);
    const pos = ((timeSec + songTrack.startOffsetSec) % songDur + songDur) % songDur;
    const idx = Math.min(
      songTrack.energyEnvelope.length - 1,
      Math.max(0, Math.floor(pos * 20))
    );
    return songTrack.energyEnvelope[idx] ?? 0.3;
  }
  // Procedural rhythmic energy for built-in tracks
  if (audioType === 'lofi-beat') {
    const beat = (timeSec * 1.45) % 1;
    return Math.exp(-beat * 5.5) * 0.85 + 0.15;
  }
  if (audioType === 'pulse-drone') {
    return 0.35 + 0.45 * Math.pow((Math.sin(timeSec * Math.PI * 1.2) + 1) * 0.5, 2);
  }
  if (audioType === 'cinema-swell') {
    return 0.3 + 0.5 * ((Math.sin(timeSec * 0.5) + 1) * 0.5);
  }
  return 0.25 + 0.2 * ((Math.sin(timeSec * 1.1) + 1) * 0.5);
}

export async function renderAmbientAudioPCM(
  audioType: AmbientAudioType,
  durationSeconds: number,
  sampleRate = 44100,
  songTrack?: SongTrack | null
): Promise<Float32Array[]> {
  if (audioType === 'none') return [];

  const totalFrames = Math.max(1, Math.floor(durationSeconds * sampleRate));
  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const master = offlineCtx.createGain();

  const fadeDur = Math.min(1.2, durationSeconds * 0.18);
  const targetVol =
    audioType === 'custom-song' && songTrack
      ? Math.max(0.02, (songTrack.volume / 100) * 0.9)
      : 0.24;

  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(targetVol, fadeDur);
  master.gain.setValueAtTime(targetVol, Math.max(0, durationSeconds - fadeDur));
  master.gain.linearRampToValueAtTime(0.001, durationSeconds);
  master.connect(offlineCtx.destination);

  if (audioType === 'custom-song' && songTrack?.buffer) {
    const src = offlineCtx.createBufferSource();
    src.buffer = songTrack.buffer;
    src.loop = true;
    const offset = Math.min(
      Math.max(0, songTrack.startOffsetSec),
      Math.max(0, songTrack.buffer.duration - 0.5)
    );
    src.start(0, offset);
    src.stop(durationSeconds);
    src.connect(master);
    const rendered = await offlineCtx.startRendering();
    return [rendered.getChannelData(0), rendered.getChannelData(1)];
  }

  if (audioType === 'warm-pad' || audioType === 'pulse-drone' || audioType === 'cinema-swell') {
    const freqs =
      audioType === 'warm-pad'
        ? [130.81, 196.0, 246.94, 293.66]
        : audioType === 'cinema-swell'
          ? [98.0, 146.83, 196.0, 293.66, 392.0]
          : [110.0, 164.81, 220.0, 329.63];

    const filter = offlineCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(audioType === 'cinema-swell' ? 920 : 620, 0);
    filter.connect(master);

    if (audioType === 'pulse-drone' || audioType === 'cinema-swell') {
      const lfo = offlineCtx.createOscillator();
      const lfoGain = offlineCtx.createGain();
      lfo.frequency.value = audioType === 'cinema-swell' ? 0.25 : 0.55;
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(0);
      lfo.stop(durationSeconds);
    }

    freqs.forEach((f, idx) => {
      const osc = offlineCtx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = offlineCtx.createGain();
      g.gain.value = 0.24 / freqs.length;
      osc.connect(g);
      g.connect(filter);
      osc.start(0);
      osc.stop(durationSeconds);
    });
  } else if (audioType === 'lofi-beat') {
    const chords = [174.61, 220.0, 261.63, 329.63];
    const filter = offlineCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 740;
    filter.connect(master);

    chords.forEach((f) => {
      const osc = offlineCtx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = offlineCtx.createGain();
      g.gain.value = 0.14 / chords.length;
      osc.connect(g);
      g.connect(filter);
      osc.start(0);
      osc.stop(durationSeconds);
    });

    // Soft kick pulse on beats
    const beatInterval = 1 / 1.45;
    for (let t = 0; t < durationSeconds; t += beatInterval) {
      const kick = offlineCtx.createOscillator();
      const kg = offlineCtx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(115, t);
      kick.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      kg.gain.setValueAtTime(0.45, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      kick.connect(kg);
      kg.connect(master);
      kick.start(t);
      kick.stop(Math.min(durationSeconds, t + 0.25));
    }
  } else if (audioType === 'rain-wash') {
    const bufferSize = sampleRate * 2;
    const noiseBuffer = offlineCtx.createBuffer(2, bufferSize, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.03 * white) / 1.03;
        last = data[i];
        data[i] *= 2.4;
      }
    }
    const src = offlineCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filter = offlineCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.6;

    src.connect(filter);
    filter.connect(master);
    src.start(0);
    src.stop(durationSeconds);
  }

  const rendered = await offlineCtx.startRendering();
  return [rendered.getChannelData(0), rendered.getChannelData(1)];
}

export class LiveAmbientPreview {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopNodes: Array<() => void> = [];
  private activeKey = '';

  public start(type: AmbientAudioType, songTrack?: SongTrack | null, playheadSec = 0) {
    const nextKey = `${type}:${songTrack?.id ?? ''}:${songTrack?.startOffsetSec ?? 0}`;
    if (this.activeKey === nextKey && this.ctx) {
      if (this.masterGain && this.ctx) {
        const vol =
          type === 'custom-song' && songTrack
            ? Math.max(0.01, (songTrack.volume / 100) * 0.75)
            : 0.16;
        this.masterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.08);
      }
      return;
    }

    this.stop();
    if (type === 'none') return;
    if (type === 'custom-song' && !songTrack?.buffer) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    const vol =
      type === 'custom-song' && songTrack
        ? Math.max(0.01, (songTrack.volume / 100) * 0.75)
        : 0.16;
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.25);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.activeKey = nextKey;

    if (type === 'custom-song' && songTrack?.buffer) {
      const src = ctx.createBufferSource();
      src.buffer = songTrack.buffer;
      src.loop = true;
      const offset =
        ((playheadSec + songTrack.startOffsetSec) % Math.max(0.5, songTrack.durationSec) +
          songTrack.durationSec) %
        songTrack.durationSec;
      src.start(0, offset);
      src.connect(master);
      this.stopNodes.push(() => {
        try {
          src.stop();
        } catch {}
      });
      return;
    }

    if (type === 'warm-pad' || type === 'pulse-drone' || type === 'cinema-swell') {
      const freqs =
        type === 'warm-pad'
          ? [130.81, 196.0, 246.94, 293.66]
          : type === 'cinema-swell'
            ? [98.0, 146.83, 196.0, 293.66, 392.0]
            : [110.0, 164.81, 220.0, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = type === 'cinema-swell' ? 920 : 620;
      filter.connect(master);

      if (type === 'pulse-drone' || type === 'cinema-swell') {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = type === 'cinema-swell' ? 0.25 : 0.55;
        lfoGain.gain.value = 300;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        this.stopNodes.push(() => {
          try {
            lfo.stop();
          } catch {}
        });
      }

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.22 / freqs.length;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.stopNodes.push(() => {
          try {
            osc.stop();
          } catch {}
        });
      });
    } else if (type === 'lofi-beat') {
      const chords = [174.61, 220.0, 261.63, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      filter.connect(master);
      chords.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.16 / chords.length;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.stopNodes.push(() => {
          try {
            osc.stop();
          } catch {}
        });
      });
    } else if (type === 'rain-wash') {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = noiseBuffer.getChannelData(ch);
        let last = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (last + 0.03 * white) / 1.03;
          last = data[i];
          data[i] *= 2.4;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.6;
      src.connect(filter);
      filter.connect(master);
      src.start();
      this.stopNodes.push(() => {
        try {
          src.stop();
        } catch {}
      });
    }
  }

  public updateVolume(type: AmbientAudioType, songTrack?: SongTrack | null) {
    if (!this.masterGain || !this.ctx) return;
    const vol =
      type === 'custom-song' && songTrack
        ? Math.max(0.01, (songTrack.volume / 100) * 0.75)
        : 0.16;
    this.masterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05);
  }

  public stop() {
    this.stopNodes.forEach((fn) => fn());
    this.stopNodes = [];
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {}
    }
    this.ctx = null;
    this.masterGain = null;
    this.activeKey = '';
  }
}
