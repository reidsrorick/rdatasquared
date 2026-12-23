// Turns workout settings into a list of timed segments, and the segments into
// ONE audio track with every beep baked in at the right moment. Phones suspend
// JavaScript timers when locked but keep playing audio, so the track is the clock.

export const RATE = 8000; // 8 kHz, 8-bit mono: about 29 MB per hour, in memory only
export const MAX_SECONDS = 3 * 3600;
const TAIL = 3; // room for the finish chime

export const LABELS = { prep: "Get ready", warmup: "Warm-up", work: "Active", rest: "Break", cooldown: "Cool-down" };

export function buildSegments(w) {
  const out = [];
  let t = 0;
  const add = (kind, length, round = 0) => {
    if (length <= 0) return;
    out.push({ kind, round, start: t, end: t + length });
    t += length;
  };
  add("prep", w.prep);
  add("warmup", w.warmup);
  for (let r = 1; r <= w.rounds; r++) {
    add("work", w.work, r);
    if (r < w.rounds) add("rest", w.rest, r); // no break after the last round
  }
  add("cooldown", w.cooldown);
  return out;
}

// [offset seconds, frequency, length]
const CUES = {
  work: [[0, 1175, 0.16], [0.2, 1568, 0.45]],       // rising: go
  rest: [[0, 784, 0.2], [0.25, 523, 0.55]],         // falling: ease off
  warmup: [[0, 988, 0.4]],
  cooldown: [[0, 784, 0.2], [0.25, 523, 0.55]],
  prep: [[0, 988, 0.15]],                           // confirms sound works
  finish: [[0, 1047, 0.2], [0.25, 1319, 0.2], [0.5, 1568, 0.2], [0.75, 2093, 0.8]],
};

export function buildCues(segments) {
  const tones = [];
  const cue = (at, name) => CUES[name].forEach(([o, f, d]) => tones.push([at + o, f, d]));
  segments.forEach((s, i) => {
    cue(s.start, s.kind);
    if (s.end - s.start >= 5) for (const n of [3, 2, 1]) tones.push([s.end - n, 988, 0.1]);
    if (i === segments.length - 1) cue(s.end, "finish");
  });
  return tones;
}

export function renderWav(segments) {
  const total = segments.at(-1).end + TAIL;
  const samples = Math.round(total * RATE);
  const bytes = new Uint8Array(44 + samples + (samples % 2)).fill(128); // 128 = silence
  const v = new DataView(bytes.buffer);
  const text = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, bytes.length - 8, true); text(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  text(36, "data"); v.setUint32(40, samples, true);

  for (const [at, freq, length] of buildCues(segments)) {
    const from = Math.round(at * RATE), n = Math.round(length * RATE);
    for (let i = 0; i < n && from + i < samples; i++) {
      const p = (2 * Math.PI * freq * i) / RATE;
      const edge = Math.min(1, i / 40, (n - i) / 200); // short fades prevent clicks
      // Clipped sine: sounds louder than a pure tone, so it carries outdoors
      const wave = Math.max(-1, Math.min(1, Math.sin(p) * 1.8));
      bytes[44 + from + i] = 128 + Math.round(120 * edge * wave);
    }
  }
  return bytes;
}

export const clock = (s) => {
  s = Math.max(0, Math.ceil(s - 0.02));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
