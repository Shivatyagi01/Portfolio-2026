/**
 * Optional sound for v5, synthesised with Web Audio: a low ambient hum that brightens as the
 * page scrolls, small blips for hover and click, and a whoosh for big moments. Off by default;
 * browsers only allow audio after a click or key press, so the context is created on demand.
 */
export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode;
  let humFilter: BiquadFilterNode;
  let enabled = false;

  function build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 320;
    humFilter.Q.value = 6;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.16;
    humFilter.connect(humGain).connect(master);
    [55, 55.4, 82.5, 110.2].forEach((f, i) => {
      const o = ctx!.createOscillator();
      o.type = i < 2 ? 'sawtooth' : 'sine';
      o.frequency.value = f;
      const g = ctx!.createGain();
      g.gain.value = i < 2 ? 0.25 : 0.4;
      o.connect(g).connect(humFilter);
      o.start();
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const amt = ctx.createGain();
    amt.gain.value = 120;
    lfo.connect(amt).connect(humFilter.frequency);
    lfo.start();
    return true;
  }

  function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    async toggle(on = !enabled) {
      enabled = on;
      if (on && !ctx && !build()) return (enabled = false);
      if (!ctx) return enabled;
      if (on && ctx.state === 'suspended') await ctx.resume();
      master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.2);
      if (on) tone(880, 0.25, 'triangle', 0.2, 1.5);
      return enabled;
    },
    /** 0..1 page progress: the hum opens up as you go deeper. */
    scroll(p: number) {
      if (!ctx || !enabled) return;
      humFilter.frequency.setTargetAtTime(260 + p * 900, ctx.currentTime, 0.4);
    },
    hover() {
      tone(1400, 0.06, 'sine', 0.05);
    },
    click() {
      tone(660, 0.14, 'triangle', 0.15, 1.6);
    },
    whoosh() {
      tone(180, 0.9, 'sawtooth', 0.12, 0.25);
      tone(90, 1.1, 'sine', 0.2, 0.5);
    },
    pause(hidden: boolean) {
      if (!ctx) return;
      if (hidden) ctx.suspend();
      else if (enabled) ctx.resume();
    },
    get enabled() {
      return enabled;
    },
  };
}
