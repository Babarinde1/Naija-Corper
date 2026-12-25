/**
 * Raw 16-bit signed PCM audio helpers for Gemini Live API
 * (16kHz mono input -> 24kHz mono output).
 */

export function float32ToPcm16Base64(input: Float32Array): string {
  const bytes = new Uint8Array(input.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const output = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    output[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return output;
}

export function computeRmsLevel(input: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    sum += input[i] * input[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, input.length));
  return Math.min(1, rms * 5.2);
}

/**
 * Gentle dual-tone ringback tone (440 Hz + 480 Hz) synthesized via Web Audio API.
 * Plays smoothly in a natural cadence (1.5s on, 2.0s pause) while connecting and
 * until the assistant emits its first spoken audio chunk.
 */
export function createRingbackPlayer(ctx: AudioContext): { start: () => void; stop: () => void } {
  let osc1: OscillatorNode | null = null;
  let osc2: OscillatorNode | null = null;
  let gainNode: GainNode | null = null;
  let cycleTimer: number | null = null;
  let stopped = false;

  const scheduleBurst = () => {
    if (stopped || !gainNode || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    const peak = 0.06; // Clear, comfortable phone ringback volume
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(peak, now + 0.04);
    gainNode.gain.setValueAtTime(peak, now + 1.45);
    gainNode.gain.linearRampToValueAtTime(0.0001, now + 1.52);
  };

  return {
    start() {
      if (osc1 || stopped || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      gainNode.connect(ctx.destination);

      osc1 = ctx.createOscillator();
      osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(440, ctx.currentTime);
      osc2.frequency.setValueAtTime(480, ctx.currentTime);
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      osc1.start();
      osc2.start();

      scheduleBurst();
      cycleTimer = window.setInterval(scheduleBurst, 3500);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      if (cycleTimer !== null) {
        window.clearInterval(cycleTimer);
        cycleTimer = null;
      }
      if (gainNode && ctx.state !== 'closed') {
        const now = ctx.currentTime;
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.04);
      }
      const o1 = osc1;
      const o2 = osc2;
      const gn = gainNode;
      osc1 = null;
      osc2 = null;
      gainNode = null;
      window.setTimeout(() => {
        try {
          o1?.stop();
          o2?.stop();
          o1?.disconnect();
          o2?.disconnect();
          gn?.disconnect();
        } catch {
          // Already stopped/closed
        }
      }, 80);
    },
  };
}

