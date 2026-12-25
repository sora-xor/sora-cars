// Exercise a live filter's delay line in a real browser. Both channels use
// the same render clock and input. Only the left filter has a prior note.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const { outputFiles } = await build({
  entryPoints: ['src/game/music-synth.ts'], bundle: true, write: false, format: 'iife', globalName: 'synth',
});
const browser = await chromium.launch({ channel: process.env.SORA_CHROMIUM_CHANNEL });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  for (const rate of [44100, 48000, 96000]) {
    const result = await page.evaluate(async rate => {
      const ctx = new OfflineAudioContext(2, rate, rate);
      const controls = new synth.LiveVoiceControls(ctx);
      const pair = ctx.createChannelMerger(2);
      pair.connect(ctx.destination);

      // Disconnect at full volume, with a high resonance and active automation.
      const old = controls.lowpass(), osc = ctx.createOscillator();
      old.Q.value = 24;
      old.frequency.setValueAtTime(850, 0);
      old.frequency.setTargetAtTime(820, .03, .1);
      osc.frequency.value = 840;
      osc.connect(old).connect(pair, 0, 0);
      osc.start();
      osc.stop(.4);
      let premature = false, reused = false;
      const release = ctx.suspend(.18).then(() => {
        osc.disconnect();
        old.disconnect();
        controls.release([old]);
        premature = old === controls.lowpass();
        return ctx.resume();
      });
      const borrow = ctx.suspend(.29).then(() => {
        const next = controls.lowpass();
        reused = next === old;
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, rate / 2, rate);
        const data = src.buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = .6 * Math.sin(i * .06) + .4 * Math.cos(i * .19);
        [next, ctx.createBiquadFilter()].forEach((filter, channel) => {
          filter.Q.value = 2.6;
          filter.frequency.setValueAtTime(390, .3);
          filter.frequency.linearRampToValueAtTime(4100, .45);
          filter.frequency.setTargetAtTime(725, .48, .07);
          src.connect(filter).connect(pair, 0, channel);
        });
        src.start(.3);
        return ctx.resume();
      });
      const [audio] = await Promise.all([ctx.startRendering(), release, borrow]);
      const left = audio.getChannelData(0), right = audio.getChannelData(1);
      let prior = 0, peak = 0, error = 0;
      for (let i = 0; i < left.length; i++) {
        if (i < .18 * rate) prior = Math.max(prior, Math.abs(left[i]));
        if (i > .2 * rate) error = Math.max(error, Math.abs(left[i] - right[i]));
        peak = Math.max(peak, Math.abs(right[i]));
      }
      return { rate, prior, premature, reused, peak, error };
    }, rate);
    console.log(result);
    assert.ok(result.prior > 1 && result.peak > .2);
    assert.ok(!result.premature && result.reused);
    assert.ok(result.error < 1e-6, 'residual signal or a change in the next note');
  }
} finally {
  await browser.close();
}
