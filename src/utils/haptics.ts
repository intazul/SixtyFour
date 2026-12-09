// Tactile Haptics & Procedural Luxury Marble-Acoustic Web Audio Synthesis (100% Offline)

type HapticType =
  | 'select'
  | 'premove'
  | 'move'
  | 'capture'
  | 'check'
  | 'win'
  | 'error'
  | 'ui'
  | 'brilliancy'
  | 'tick'
  | 'shatter';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function triggerHaptic(type: HapticType, hapticsEnabled: boolean, soundEnabled: boolean): void {
  if (hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      switch (type) {
        case 'select':
          navigator.vibrate(7);
          break;
        case 'premove':
          navigator.vibrate(10);
          break;
        case 'move':
          navigator.vibrate(15);
          break;
        case 'capture':
          navigator.vibrate([18, 24, 24]);
          break;
        case 'check':
          navigator.vibrate([22, 28, 34]);
          break;
        case 'win':
          navigator.vibrate([20, 36, 20, 36, 48]);
          break;
        case 'brilliancy':
          navigator.vibrate([28, 24, 40, 22, 55]);
          break;
        case 'shatter':
          navigator.vibrate([30, 20, 45]);
          break;
        case 'tick':
          navigator.vibrate(9);
          break;
        case 'error':
          navigator.vibrate([28, 22, 28]);
          break;
        case 'ui':
          navigator.vibrate(5);
          break;
      }
    } catch {
      // Ignore vibration errors on unsupported browsers
    }
  }

  if (soundEnabled) {
    playLuxuryTone(type);
  }
}

function playLuxuryTone(type: HapticType): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  try {
    if (type === 'select' || type === 'ui' || type === 'tick' || type === 'premove') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const freq =
        type === 'select'
          ? 840
          : type === 'premove'
            ? 960
            : type === 'tick'
              ? 1040
              : 620;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'premove' ? 540 : 320, now + 0.036);
      gain.gain.setValueAtTime(type === 'tick' ? 0.028 : 0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.048);
      return;
    }

    if (type === 'move') {
      // Warm weighted marble-wood thock + crisp ceramic contact
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(225, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(64, now + 0.088);
      bodyGain.gain.setValueAtTime(0.21, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime(1280, now);
      clickOsc.frequency.exponentialRampToValueAtTime(280, now + 0.024);
      clickGain.gain.setValueAtTime(0.065, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);

      bodyOsc.start(now);
      bodyOsc.stop(now + 0.11);
      clickOsc.start(now);
      clickOsc.stop(now + 0.035);
      return;
    }

    if (type === 'capture' || type === 'shatter') {
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(type === 'shatter' ? 440 : 320, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(58, now + 0.15);
      bodyGain.gain.setValueAtTime(0.26, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      const snapOsc = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snapOsc.type = 'sine';
      snapOsc.frequency.setValueAtTime(type === 'shatter' ? 2100 : 1620, now);
      snapOsc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
      snapGain.gain.setValueAtTime(0.11, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      snapOsc.connect(snapGain);
      snapGain.connect(ctx.destination);

      bodyOsc.start(now);
      bodyOsc.stop(now + 0.18);
      snapOsc.start(now);
      snapOsc.stop(now + 0.115);
      return;
    }

    if (type === 'check') {
      [587.33, 880.0].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.04);
        gain.gain.setValueAtTime(0.095, now + i * 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.04);
        osc.stop(now + i * 0.04 + 0.26);
      });
      return;
    }

    if (type === 'brilliancy') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.048);
        gain.gain.setValueAtTime(0.085, now + i * 0.048);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.048 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.048);
        osc.stop(now + i * 0.048 + 0.44);
      });
      return;
    }

    if (type === 'win') {
      [440, 554.37, 659.25, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.068);
        gain.gain.setValueAtTime(0.08, now + i * 0.068);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.068 + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.068);
        osc.stop(now + i * 0.068 + 0.38);
      });
      return;
    }

    if (type === 'error') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(102, now + 0.11);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  } catch {
    // Ignore audio errors
  }
}
