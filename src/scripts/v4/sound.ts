/**
 * Ride sound, synthesised with Web Audio (no audio files):
 * - engine: detuned sawtooths + a sub square through a low-pass, pitch follows speed through
 *   five "gears", and it gets louder and brighter when the bike is accelerating;
 * - wind: filtered noise that rises with speed;
 * - a two-note chime on arriving at a checkpoint, and a short rev on start.
 * Browsers only allow audio after a click or key press, so the context is created lazily.
 */
export type RideSound = ReturnType<typeof createRideSound>;

const GEARS = [0, 45, 90, 140, 200, 300]; // km/h where each gear tops out

export function createRideSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode;
  let engineGain: GainNode;
  let engineFilter: BiquadFilterNode;
  let windGain: GainNode;
  let windFilter: BiquadFilterNode;
  let oscs: OscillatorNode[] = [];
  let mults: number[] = [];
  let enabled = false;
  let lastKmh = 0;
  let throttle = 0;

  function build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    // Engine
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 500;
    engineFilter.Q.value = 4;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.18;
    engineFilter.connect(engineGain).connect(master);
    const voices: [OscillatorType, number, number][] = [
      ['sawtooth', 1, 0.35],
      ['sawtooth', 1.007, 0.3],
      ['square', 0.5, 0.25],
    ];
    mults = voices.map((v) => v[1]);
    oscs = voices.map(([type, mult, vol]) => {
      const o = ctx!.createOscillator();
      o.type = type;
      o.frequency.value = 40 * mult;
      const g = ctx!.createGain();
      g.gain.value = vol;
      o.connect(g).connect(engineFilter);
      o.start();
      return o;
    });
    // A slow wobble on the filter gives the idle a lumpy, mechanical feel.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 7;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 90;
    lfo.connect(lfoAmt).connect(engineFilter.frequency);
    lfo.start();

    // Wind
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.7;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter).connect(windGain).connect(master);
    src.start();
    return true;
  }

  /** Called every frame with the speed shown on the speedo (km/h) and the frame time. */
  function update(kmh: number, dt: number) {
    if (!ctx || !enabled || dt <= 0) return;
    const accel = (kmh - lastKmh) / dt;
    lastKmh = kmh;
    throttle += ((accel > 4 ? 1 : accel < -4 ? 0 : 0.3) - throttle) * Math.min(1, dt * 5);

    let gear = 1;
    while (gear < GEARS.length - 1 && kmh > GEARS[gear]) gear++;
    const lo = GEARS[gear - 1];
    const hi = GEARS[gear];
    const rpm = kmh < 2 ? 0 : (kmh - lo) / (hi - lo); // 0..1 within the gear
    const base = 38 + rpm * 95 + (gear - 1) * 6;
    const t = ctx.currentTime;
    const glide = 0.08;
    oscs.forEach((o, i) => o.frequency.setTargetAtTime(base * mults[i], t, glide));
    engineFilter.frequency.setTargetAtTime(380 + rpm * 900 + throttle * 900, t, glide);
    engineGain.gain.setTargetAtTime(0.14 + throttle * 0.12 + Math.min(kmh, 200) / 2500, t, 0.1);

    const w = Math.min(1, kmh / 220);
    windGain.gain.setTargetAtTime(w * w * 0.35, t, 0.2);
    windFilter.frequency.setTargetAtTime(400 + w * 1400, t, 0.2);
  }

  function chime() {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ctx!.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx!.createGain();
      const at = t + i * 0.12;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.22, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
      o.connect(g).connect(master);
      o.start(at);
      o.stop(at + 0.65);
    });
  }

  /** A quick blip of the throttle. */
  function rev() {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    oscs.forEach((o, i) => {
      const m = mults[i];
      o.frequency.cancelScheduledValues(t);
      o.frequency.setValueAtTime(40 * m, t);
      o.frequency.linearRampToValueAtTime(150 * m, t + 0.18);
      o.frequency.exponentialRampToValueAtTime(40 * m, t + 0.9);
    });
    engineFilter.frequency.cancelScheduledValues(t);
    engineFilter.frequency.setValueAtTime(2400, t);
    engineFilter.frequency.setTargetAtTime(500, t + 0.2, 0.25);
  }

  async function setEnabled(on: boolean) {
    enabled = on;
    if (on && !ctx && !build()) {
      enabled = false;
      return false;
    }
    if (!ctx) return enabled;
    if (on && ctx.state === 'suspended') await ctx.resume();
    master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.15);
    return enabled;
  }

  /** Quiet while the tab is hidden; back on return if sound was on. */
  function pause(hidden: boolean) {
    if (!ctx) return;
    if (hidden) ctx.suspend();
    else if (enabled) ctx.resume();
  }

  return {
    update,
    chime,
    rev,
    setEnabled,
    pause,
    get enabled() {
      return enabled;
    },
  };
}
