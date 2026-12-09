const SOUND_ENABLED_STORAGE_KEY = 'ish_web_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;

export function getTerminalAudioEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
  } catch {}
  return true;
}

export function setTerminalAudioEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_ENABLED_STORAGE_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent('ish:sound-setting-changed', { detail: enabled }));
  } catch {}
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export type RetroSoundKind = 'exec' | 'error' | 'clear';

/**
 * Plays a subtle, low-volume synthesized retro CRT / VT100 terminal chirp
 * using the Web Audio API (no external audio assets required).
 */
export function playRetroCommandSound(kind: RetroSoundKind = 'exec', forcePlay = false): void {
  if (!forcePlay && !getTerminalAudioEnabled()) return;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'error') {
      // Subtle low double-tone buzz for command errors
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.setValueAtTime(160, now + 0.045);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.032, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
      return;
    }

    if (kind === 'clear') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.055);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.025, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
      return;
    }

    // Standard subtle mechanical terminal key / chirp feedback
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.032);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.028, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore browser autoplay restrictions or missing audio hardware
  }
}
