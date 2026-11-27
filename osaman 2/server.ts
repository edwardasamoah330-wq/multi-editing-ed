import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(msg);
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 750 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastErr;
}

function extractJsonObject<T>(rawText: string | undefined): T {
  const trimmed = (rawText ?? '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error('The AI model returned an invalid JSON payload. Please try again.');
  }
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string {
  let cleaned = rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"(?:javascript:|https?:|data:(?!image\/))[^"]*"|'(?:javascript:|https?:|data:(?!image\/))[^']*')/gi, '');

  const svgStart = cleaned.indexOf('<svg');
  const svgEnd = cleaned.lastIndexOf('</svg>');
  if (svgStart !== -1 && svgEnd !== -1) {
    cleaned = cleaned.slice(svgStart, svgEnd + 6);
  } else {
    throw new Error('Generated artwork did not contain a valid SVG root.');
  }

  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace('<svg', `<svg viewBox="0 0 ${width} ${height}"`);
  }
  if (!/xmlns\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return cleaned;
}

function getDimensionsForAspect(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 900, height: 1600 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '16:9':
    default:
      return { width: 1600, height: 900 };
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/generate-photo', async (req: Request, res: Response) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const style = typeof req.body?.style === 'string' ? req.body.style.trim() : 'Cinematic Atmospheric';
      const aspectRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '16:9';

      if (!prompt || prompt.length > 500) {
        return res.status(400).json({ error: 'Please provide a scene description between 1 and 500 characters.' });
      }

      const { width, height } = getDimensionsForAspect(aspectRatio);
      const ai = getAIClient();

      const systemInstruction = `You are a master scenic illustrator and visual artist generating rich, atmospheric, multi-layered vector artwork as clean SVG markup sized exactly viewBox="0 0 ${width} ${height}".
Compose every artwork with:
- Rich atmospheric sky/backdrop linearGradient and radialGradient glows in <defs>
- Layered depth planes (distant horizon, midground terrain/architecture/forms, foreground framing silhouettes)
- Subtle lighting rays, reflections, celestial bodies or ambient bokeh orbs, and crisp geometric/organic paths
- NO text labels inside the SVG, NO external URLs, NO <script>, NO event handlers.
- Output valid JSON matching the schema.`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Create a striking ${style} visual scene for: "${prompt}". Canvas viewBox must be "0 0 ${width} ${height}". Make it richly detailed with depth, lighting, and atmosphere suitable for animating into a cinematic video.`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short 2-4 word artwork title.' },
              svgMarkup: {
                type: Type.STRING,
                description: `Complete standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">...</svg> artwork.`,
              },
              suggestedMotion: {
                type: Type.STRING,
                description: 'One of: ken-burns-in, ken-burns-out, pan-left, pan-right, drift-float, zoom-pulse',
              },
              suggestedColorGrade: {
                type: Type.STRING,
                description: 'One of: natural, cinema-teal, golden-hour, noir-film, dusk-amber, mist-fade, vivid',
              },
              suggestedParticles: {
                type: Type.STRING,
                description: 'One of: none, dust, rain, snow, embers, bokeh',
              },
            },
            required: ['title', 'svgMarkup', 'suggestedMotion', 'suggestedColorGrade', 'suggestedParticles'],
          },
        },
        })
      );

      const parsed = extractJsonObject<{
        title?: string;
        svgMarkup?: string;
        suggestedMotion?: string;
        suggestedColorGrade?: string;
        suggestedParticles?: string;
      }>(response.text);

      if (!parsed.svgMarkup) {
        return res.status(502).json({ error: 'The model returned an empty artwork response. Please try again.' });
      }

      const safeSvg = sanitizeSvgMarkup(parsed.svgMarkup, width, height);

      return res.json({
        title: parsed.title || 'AI Scene',
        svgMarkup: safeSvg,
        width,
        height,
        suggestedMotion: parsed.suggestedMotion || 'ken-burns-in',
        suggestedColorGrade: parsed.suggestedColorGrade || 'natural',
        suggestedParticles: parsed.suggestedParticles || 'dust',
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to generate AI photo.';
      const isBusy = /503|UNAVAILABLE|high demand/i.test(rawMessage);
      console.error('generate-photo error:', rawMessage);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'The AI model is temporarily experiencing high demand. Please retry in a few seconds.'
          : rawMessage,
      });
    }
  });

  app.post('/api/ai/direct-video', async (req: Request, res: Response) => {
    try {
      const moodPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const durationSeconds = Math.min(60, Math.max(1, Number(req.body?.durationSeconds) || 15));
      const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';

      const ai = getAIClient();

      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
      if (match && match[2].length < 15_000_000) {
        parts.push({
          inlineData: {
            mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
            data: match[2],
          },
        });
      }

      parts.push({
        text: `Direct a ${durationSeconds}-second photo-to-video animation.${moodPrompt ? ` User creative intent: "${moodPrompt}".` : ' Analyze the image mood and craft a cohesive cinematic motion and effects preset.'}`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            systemInstruction: `You are a cinematic motion designer and colorist. Choose exact motion, color grading, particle atmosphere, and optical effect intensities (0-100) tailored to the photo and target video duration (${durationSeconds}s). Keep titleText short (2-4 words) and subtitleText concise (3-6 words).`,
            responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              motion: {
                type: Type.STRING,
                description: 'One of: ken-burns-in, ken-burns-out, pan-left, pan-right, drift-float, handheld, zoom-pulse, cinematic-tilt',
              },
              motionIntensity: { type: Type.INTEGER },
              colorGrade: {
                type: Type.STRING,
                description: 'One of: natural, cinema-teal, golden-hour, noir-film, dusk-amber, mist-fade, vivid',
              },
              gradeIntensity: { type: Type.INTEGER },
              particles: {
                type: Type.STRING,
                description: 'One of: none, dust, rain, snow, embers, bokeh, starlight, confetti',
              },
              particleDensity: { type: Type.INTEGER },
              liveAnimal: {
                type: Type.STRING,
                description: 'Optional animated animal overlay fitting the scene. One of: none, butterflies, birds, fireflies, koi-fish, deer, cats, dogs, horses, dolphins, dragonflies',
              },
              filmGrain: { type: Type.INTEGER },
              vignette: { type: Type.INTEGER },
              lightLeak: { type: Type.INTEGER },
              chromaticAberration: { type: Type.INTEGER },
              vhsScanlines: { type: Type.INTEGER },
              bloomGlow: { type: Type.INTEGER },
              ambientAudio: {
                type: Type.STRING,
                description: 'One of: none, warm-pad, lofi-beat, cinema-swell, rain-wash, pulse-drone',
              },
              titleText: { type: Type.STRING },
              subtitleText: { type: Type.STRING },
              directorNote: { type: Type.STRING },
            },
            required: [
              'motion',
              'motionIntensity',
              'colorGrade',
              'gradeIntensity',
              'particles',
              'particleDensity',
              'liveAnimal',
              'filmGrain',
              'vignette',
              'lightLeak',
              'chromaticAberration',
              'vhsScanlines',
              'bloomGlow',
              'ambientAudio',
              'titleText',
              'subtitleText',
              'directorNote',
            ],
          },
        },
        })
      );

      const parsed = extractJsonObject<Record<string, unknown>>(response.text);
      return res.json(parsed);
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to direct video settings.';
      const isBusy = /503|UNAVAILABLE|high demand/i.test(rawMessage);
      console.error('direct-video error:', rawMessage);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'The AI model is temporarily experiencing high demand. Please retry in a few seconds.'
          : rawMessage,
      });
    }
  });

  app.post('/api/ai/pick-command', async (req: Request, res: Response) => {
    try {
      const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
      const durationSeconds = Math.min(60, Math.max(1, Number(req.body?.durationSeconds) || 15));
      const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';

      if (!command) {
        return res.status(400).json({ error: 'Please enter or speak a command.' });
      }

      const ai = getAIClient();
      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
      if (match && match[2].length < 15_000_000) {
        parts.push({
          inlineData: {
            mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
            data: match[2],
          },
        });
      }

      parts.push({
        text: `Look at the photo and execute this live-video Pick Command for a ${durationSeconds}-second video: "${command}". Decide whether a human should walk/run/hike, which animal should walk/fly/swim, what color video effect & color grade should play, and what camera motion fits.`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            systemInstruction: `You are a live-video command interpreter. Given the photo and user command, return exact JSON controlling walking humans, walking/moving animals, color video effects, particles, and motion. Only set liveHuman or liveAnimal to non-'none' if it matches the photo or the user's command asks for a person/human or animal.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                liveHuman: {
                  type: Type.STRING,
                  description: 'One of: none, person-walk, couple-walk, runner, hiker',
                },
                humanCount: { type: Type.INTEGER },
                humanSpeed: { type: Type.INTEGER },
                humanDirection: {
                  type: Type.STRING,
                  description: 'One of: right, left',
                },
                liveAnimal: {
                  type: Type.STRING,
                  description: 'One of: none, butterflies, birds, fireflies, koi-fish, deer, cats, dogs, horses, dolphins, dragonflies',
                },
                animalCount: { type: Type.INTEGER },
                animalSpeed: { type: Type.INTEGER },
                animalDirection: {
                  type: Type.STRING,
                  description: 'One of: auto, right, left',
                },
                motion: {
                  type: Type.STRING,
                  description: 'One of: ken-burns-in, ken-burns-out, pan-left, pan-right, drift-float, handheld, zoom-pulse, cinematic-tilt',
                },
                colorGrade: {
                  type: Type.STRING,
                  description: 'One of: natural, cinema-teal, golden-hour, noir-film, dusk-amber, mist-fade, vivid',
                },
                colorEffect: {
                  type: Type.STRING,
                  description: 'One of: none, rainbow-pulse, warm-sunset, cool-ocean, neon-duotone, prism-aura, golden-glow',
                },
                colorEffectIntensity: { type: Type.INTEGER },
                particles: {
                  type: Type.STRING,
                  description: 'One of: none, dust, rain, snow, embers, bokeh, starlight, confetti',
                },
                summaryNote: { type: Type.STRING },
              },
              required: [
                'liveHuman',
                'humanCount',
                'humanSpeed',
                'humanDirection',
                'liveAnimal',
                'animalCount',
                'animalSpeed',
                'animalDirection',
                'motion',
                'colorGrade',
                'colorEffect',
                'colorEffectIntensity',
                'particles',
                'summaryNote',
              ],
            },
          },
        })
      );

      const parsed = extractJsonObject<Record<string, unknown>>(response.text);
      return res.json(parsed);
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to interpret command.';
      const isBusy = /503|UNAVAILABLE|high demand/i.test(rawMessage);
      console.error('pick-command error:', rawMessage);
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'The AI model is temporarily experiencing high demand. Please retry in a few seconds.'
          : rawMessage,
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const message = err instanceof Error ? err.message : 'Server error.';
      return res.status(400).json({ error: message });
    }
    return next(err);
  });

  const httpServer = http.createServer(app);

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ED Multi Editor server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
