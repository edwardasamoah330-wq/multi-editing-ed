import { PhotoAsset } from '../types/studio';

export const STARTER_PHOTOS: PhotoAsset[] = [
  {
    id: 'sample-alpine',
    name: 'Alpine Sunrise',
    dataUrl: '/src/assets/images/sample_alpine_dawn_1795788668620.jpg',
    width: 1600,
    height: 900,
    source: 'sample',
    kind: 'photo',
    createdAt: 1,
  },
  {
    id: 'sample-coastal',
    name: 'Basalt Lighthouse',
    dataUrl: '/src/assets/images/sample_coastal_cliff_1795788669249.jpg',
    width: 1600,
    height: 900,
    source: 'sample',
    kind: 'photo',
    createdAt: 2,
  },
  {
    id: 'sample-lantern',
    name: 'Rain Lantern Alley',
    dataUrl: '/src/assets/images/sample_neon_alley_1795788669777.jpg',
    width: 900,
    height: 1600,
    source: 'sample',
    kind: 'photo',
    createdAt: 3,
  },
  {
    id: 'sample-botanical',
    name: 'Sunlit Conservatory',
    dataUrl: '/src/assets/images/sample_botanical_glass_1795788669987.jpg',
    width: 1080,
    height: 1080,
    source: 'sample',
    kind: 'photo',
    createdAt: 4,
  },
];

export async function fileToPhotoAsset(file: File): Promise<PhotoAsset> {
  if (file.type.startsWith('video/')) {
    const objectUrl = URL.createObjectURL(file);
    const meta = await new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.muted = true;
      vid.playsInline = true;
      vid.onloadedmetadata = () => {
        resolve({
          width: vid.videoWidth || 1280,
          height: vid.videoHeight || 720,
          duration: Number.isFinite(vid.duration) ? vid.duration : 10,
        });
      };
      vid.onerror = () => reject(new Error('Failed to load video file.'));
      vid.src = objectUrl;
    });

    const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Clip';
    return {
      id: `video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName.slice(0, 40),
      dataUrl: objectUrl,
      width: meta.width,
      height: meta.height,
      source: 'upload',
      kind: 'video',
      videoDurationSec: meta.duration,
      createdAt: Date.now(),
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const dims = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
    img.onerror = () => resolve({ width: 1280, height: 720 });
    img.src = dataUrl;
  });

  const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Photo';

  return {
    id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName.slice(0, 40),
    dataUrl,
    width: dims.width,
    height: dims.height,
    source: 'upload',
    kind: 'photo',
    createdAt: Date.now(),
  };
}
