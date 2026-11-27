import {
  AmbientAudioType,
  ColorGrade,
  ColorVideoEffect,
  LiveAnimalType,
  LiveHumanType,
  MotionPreset,
  ParticleType,
  VideoEffectsConfig,
} from '../types/studio';

export interface PickCommandPatch extends Partial<VideoEffectsConfig> {
  summaryNote: string;
}

export function parsePickCommandLocally(rawCommand: string): PickCommandPatch {
  const cmd = rawCommand.toLowerCase();
  const patch: PickCommandPatch = {
    summaryNote: 'Applied live scene motion and effects from your command.',
  };

  // Detect human walking commands
  if (/\b(couple|two people|friends|lovers|pair)\b/.test(cmd)) {
    patch.liveHuman = 'couple-walk';
    patch.humanCount = 1;
  } else if (/\b(run|running|jog|jogging|sprint)\b/.test(cmd)) {
    patch.liveHuman = 'runner';
    patch.humanSpeed = 130;
  } else if (/\b(hik|trail|mountain|backpack|climb|explorer)\b/.test(cmd)) {
    patch.liveHuman = 'hiker';
  } else if (/\b(human|person|man|woman|girl|boy|people|walk|walking|stroll)\b/.test(cmd)) {
    patch.liveHuman = 'person-walk';
    patch.humanCount = /\b(people|crowd|friends)\b/.test(cmd) ? 3 : 1;
  }

  if (/\b(left|backward)\b/.test(cmd)) {
    patch.humanDirection = 'left';
    patch.animalDirection = 'left';
  } else if (/\b(right|forward)\b/.test(cmd)) {
    patch.humanDirection = 'right';
    patch.animalDirection = 'right';
  }

  // Detect animal walking/moving commands
  let detectedAnimal: LiveAnimalType | undefined;
  if (/\b(dog|dogs|puppy|puppies)\b/.test(cmd)) detectedAnimal = 'dogs';
  else if (/\b(horse|horses|pony|stallion)\b/.test(cmd)) detectedAnimal = 'horses';
  else if (/\b(cat|cats|kitten|kitty)\b/.test(cmd)) detectedAnimal = 'cats';
  else if (/\b(deer|stag|doe|fawn)\b/.test(cmd)) detectedAnimal = 'deer';
  else if (/\b(butterfly|butterflies)\b/.test(cmd)) detectedAnimal = 'butterflies';
  else if (/\b(bird|birds|eagle|seagull|flock)\b/.test(cmd)) detectedAnimal = 'birds';
  else if (/\b(firefly|fireflies|glowbug)\b/.test(cmd)) detectedAnimal = 'fireflies';
  else if (/\b(koi|fish|pond)\b/.test(cmd)) detectedAnimal = 'koi-fish';
  else if (/\b(dolphin|dolphins|whale|ocean)\b/.test(cmd)) detectedAnimal = 'dolphins';
  else if (/\b(dragonfly|dragonflies)\b/.test(cmd)) detectedAnimal = 'dragonflies';
  else if (/\b(animal|animals|pet|pets|wildlife)\b/.test(cmd)) detectedAnimal = 'deer';

  if (detectedAnimal) {
    patch.liveAnimal = detectedAnimal;
    patch.animalCount = /\b(many|flock|herd|lots)\b/.test(cmd) ? 8 : 4;
  }

  // Detect Color Video Effects
  let detectedColorEffect: ColorVideoEffect | undefined;
  if (/\b(rainbow|spectrum|disco|party|psychedelic)\b/.test(cmd)) {
    detectedColorEffect = 'rainbow-pulse';
  } else if (/\b(sunset|warm|golden|amber|peach|orange)\b/.test(cmd)) {
    detectedColorEffect = 'warm-sunset';
    patch.colorGrade = 'golden-hour';
  } else if (/\b(ocean|blue|cool|ice|winter|moon|night)\b/.test(cmd)) {
    detectedColorEffect = 'cool-ocean';
    patch.colorGrade = 'cinema-teal';
  } else if (/\b(neon|cyber|violet|magenta|music|glow)\b/.test(cmd)) {
    detectedColorEffect = 'neon-duotone';
    patch.colorGrade = 'vivid';
  } else if (/\b(prism|aura|dream|magical)\b/.test(cmd)) {
    detectedColorEffect = 'prism-aura';
  } else if (/\b(gold|glow|shine|sun)\b/.test(cmd)) {
    detectedColorEffect = 'golden-glow';
  }

  if (detectedColorEffect) {
    patch.colorEffect = detectedColorEffect;
    patch.colorEffectIntensity = 70;
  }

  // Detect particles & motion
  if (/\b(rain|storm|wet)\b/.test(cmd)) patch.particles = 'rain';
  else if (/\b(snow|winter|frost)\b/.test(cmd)) patch.particles = 'snow';
  else if (/\b(fire|ember|campfire)\b/.test(cmd)) patch.particles = 'embers';
  else if (/\b(star|night|cosmos)\b/.test(cmd)) patch.particles = 'starlight';
  else if (/\b(confetti|celebrat|party)\b/.test(cmd)) patch.particles = 'confetti';
  else if (/\b(bokeh|blur|dreamy)\b/.test(cmd)) patch.particles = 'bokeh';

  if (/\b(pan left)\b/.test(cmd)) patch.motion = 'pan-left';
  else if (/\b(pan right)\b/.test(cmd)) patch.motion = 'pan-right';
  else if (/\b(zoom out)\b/.test(cmd)) patch.motion = 'ken-burns-out';
  else if (/\b(pulse|beat|music)\b/.test(cmd)) {
    patch.motion = 'zoom-pulse';
    patch.beatPulse = 65;
    patch.audioVisualizer = 60;
  } else if (/\b(walk|walking|move|live)\b/.test(cmd)) {
    patch.motion = 'drift-float';
  }

  // Validate enums cleanly
  const validHumans: LiveHumanType[] = ['none', 'person-walk', 'couple-walk', 'runner', 'hiker'];
  const validGrades: ColorGrade[] = ['natural', 'cinema-teal', 'golden-hour', 'noir-film', 'dusk-amber', 'mist-fade', 'vivid'];
  const validMotions: MotionPreset[] = ['ken-burns-in', 'ken-burns-out', 'pan-left', 'pan-right', 'drift-float', 'handheld', 'zoom-pulse', 'cinematic-tilt'];
  const validParticles: ParticleType[] = ['none', 'dust', 'rain', 'snow', 'embers', 'bokeh', 'starlight', 'confetti'];
  const validAudio: AmbientAudioType[] = ['none', 'warm-pad', 'lofi-beat', 'cinema-swell', 'rain-wash', 'pulse-drone', 'custom-song'];

  if (patch.liveHuman && !validHumans.includes(patch.liveHuman)) patch.liveHuman = 'person-walk';
  if (patch.colorGrade && !validGrades.includes(patch.colorGrade)) patch.colorGrade = 'natural';
  if (patch.motion && !validMotions.includes(patch.motion)) patch.motion = 'drift-float';
  if (patch.particles && !validParticles.includes(patch.particles)) patch.particles = 'dust';
  if (patch.ambientAudio && !validAudio.includes(patch.ambientAudio)) patch.ambientAudio = 'warm-pad';

  const activeParts: string[] = [];
  if (patch.liveHuman && patch.liveHuman !== 'none') activeParts.push(`human (${patch.liveHuman.replace('-', ' ')})`);
  if (patch.liveAnimal && patch.liveAnimal !== 'none') activeParts.push(`animal (${patch.liveAnimal})`);
  if (patch.colorEffect && patch.colorEffect !== 'none') activeParts.push(`color effect (${patch.colorEffect.replace('-', ' ')})`);

  if (activeParts.length > 0) {
    patch.summaryNote = `Picked ${activeParts.join(', ')} for live video.`;
  }

  return patch;
}
