// Tiny synthesised sound effects (Web Audio). No audio files needed.

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function audio(): AudioContext {
  ctx ??= new AudioContext();
  // created outside a click (e.g. "your turn" after a server message), the context starts suspended
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

// browsers only allow audio after a user gesture: unlock on the first click / key press
if (typeof window !== "undefined") {
  const unlock = () => {
    try {
      audio();
    } catch {
      /* audio not available */
    }
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

function tone(freq: number, dur: number, type: OscillatorType = "square", gain = 0.05, delay = 0) {
  if (!enabled) return;
  try {
    const ctx = audio();
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    /* audio not available */
  }
}

export const sfx = {
  place: () => tone(520, 0.07),
  remove: () => tone(300, 0.07),
  select: () => tone(760, 0.03, "triangle", 0.03),
  confirm: () => {
    tone(523, 0.08);
    tone(784, 0.12, "square", 0.05, 0.08);
  },
  correct: () => tone(880, 0.12, "triangle", 0.06),
  wrong: () => tone(160, 0.22, "sawtooth", 0.05),
  step: () => tone(640, 0.04, "triangle", 0.03),
  /** online: it is your turn (bright two-note chime, clearly different from the game sounds) */
  yourTurn: () => {
    tone(784, 0.18, "triangle", 0.09);
    tone(1175, 0.32, "triangle", 0.09, 0.14);
    tone(1568, 0.22, "sine", 0.04, 0.14);
  },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, "square", 0.05, i * 0.12)),
};
