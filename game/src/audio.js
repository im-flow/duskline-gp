// Synthesised sound, no audio files: an engine hum whose pitch follows the player's speed
// and a filtered-noise skid when the car slides. Everything is created lazily on the first
// user gesture (browsers block audio before one) and guarded, so a missing audio device can
// never break the game.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function init() {
    if (context) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      const master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      // Engine: two detuned sawtooths through a low-pass filter.
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      const engine2 = context.createOscillator();
      engine2.type = 'sawtooth';
      engine2.frequency.value = 83;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engine.connect(filter);
      engine2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engine.start();
      engine2.start();
      engine._second = engine2;
      // Skid: white noise through a band-pass filter.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      noise.start();
      context._master = master;
    } catch {
      context = null;
    }
  }

  return {
    /** Call on any user gesture (start, click) so the browser allows audio. */
    unlock() {
      init();
      if (context && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Follow the player's speed (px/s) and slide (px/s) each frame. */
    update(speed, slip) {
      if (!context || !engine) return;
      const t = context.currentTime;
      const rpm = 55 + Math.abs(speed) * 0.16;
      engine.frequency.setTargetAtTime(rpm, t, 0.08);
      engine._second.frequency.setTargetAtTime(rpm * 1.5, t, 0.08);
      engineGain.gain.setTargetAtTime(Math.abs(speed) > 20 ? 0.05 : 0, t, 0.1);
      skidGain.gain.setTargetAtTime(Math.abs(slip) > 70 ? 0.09 : 0, t, 0.06);
    },
    toggleMute() {
      muted = !muted;
      if (context && context._master) context._master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
