// Makes the Swedish voice lines and the animal sounds with ElevenLabs, once. The files are
// committed, so the app itself never calls ElevenLabs. Files that exist are skipped: delete one
// to make it again.
//
//   node tools/make-audio.mts [--dry-run] [--only=PREFIX]
//
// Uses the ElevenLabs CLI's own login (npx @elevenlabs/cli auth login), so there is no key here.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { LINES, SOUNDS } from '../app/shared/content.ts';

const run = promisify(execFile);
const VOICE = 'QLfvbukvQvrPOx9HXQ3x'; // Louise, warm and friendly, native Swedish, normal credit rate
const MODEL = 'eleven_v4';
const SOUND_SECONDS = 1.5;
const CREDITS_A_SECOND = 40; // sound effects; speech is one credit a character
const LIMIT = 3000; // credits in one run
const AT_ONCE = 4;

const out = new URL('../app/assets/audio/', import.meta.url).pathname;
const raw = new URL('../.audio-raw/', import.meta.url).pathname;
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7) ?? '';

const jobs = [
  ...LINES.map(({ id, text }) => ({
    id, cost: text.length,
    args: ['text-to-speech', 'convert', '--voice-id', VOICE, '--model-id', MODEL, '--language-code', 'sv', '--text', text],
  })),
  ...SOUNDS.map(({ id, prompt }) => ({
    id, cost: SOUND_SECONDS * CREDITS_A_SECOND,
    args: ['text-to-sound-effects', 'convert', '--model-id', 'eleven_text_to_sound_v2',
      '--duration-seconds', String(SOUND_SECONDS), '--prompt-influence', '0.6', '--text', prompt],
  })),
].filter(({ id }) => id.startsWith(only) && !existsSync(`${out}${id}.ogg`));

const cost = jobs.reduce((sum, job) => sum + job.cost, 0);
console.log(`${jobs.length} files to make, about ${cost} credits`);
if (cost > LIMIT) throw new Error(`That is over the limit of ${LIMIT} credits a run.`);
if (process.argv.includes('--dry-run')) process.exit(0);

/** Trims silence, brings every file to the same loudness, and keeps a soft start and end. */
async function finish(id: string): Promise<void> {
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,' +
    'silenceremove=start_periods=1:start_threshold=-45dB,areverse';
  const { stderr } = await run('ffmpeg', ['-i', `${raw}${id}.mp3`, '-af', `${trim},volumedetect`, '-f', 'null', '-']);
  const mean = Number(/mean_volume: (-?[\d.]+)/.exec(stderr)?.[1]);
  if (!Number.isFinite(mean)) throw new Error(`${id} is silent`);
  await run('ffmpeg', ['-y', '-v', 'error', '-i', `${raw}${id}.mp3`, '-af',
    `${trim},volume=${(-20 - mean).toFixed(1)}dB,alimiter=limit=0.7:level=false,afade=t=in:d=0.01,` +
    'areverse,afade=t=in:d=0.05,areverse', '-ac', '1', '-c:a', 'libopus', '-b:a', '64k', `${out}${id}.ogg`]);
}

mkdirSync(raw, { recursive: true });
mkdirSync(out, { recursive: true });
let failed = 0;
async function worker(): Promise<void> {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    try {
      // A raw file that is there was paid for already; only the finishing is done again.
      if (!existsSync(`${raw}${job.id}.mp3`)) {
        await run('npx', ['-y', '@elevenlabs/cli@latest', ...job.args,
          '--output-format', 'mp3_44100_128', '-o', `${raw}${job.id}.mp3`]);
      }
      await finish(job.id);
      console.log(`ok ${job.id}`);
    } catch (error) {
      failed++;
      rmSync(`${out}${job.id}.ogg`, { force: true });
      console.log(`FAILED ${job.id}: ${String((error as Error).message).slice(0, 300)}`);
    }
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, worker));
if (failed) process.exit(1);
