// Run under scripts/lib/capture-lock.sh against a production preview.
// Measures rAF cadence for game draws, including the HUD, AI and streaming.
// No manual time steps during sampling. This does not measure panel scanout.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { loadavg } from 'node:os';
import { resolve } from 'node:path';
import { lapPacing } from './lib/lap-pacing.mjs';
import { launchChromium } from './lib/browser-launch.mjs';

// Use 'race' in place of seconds for an AI-controlled drive from GO through
// the final flag. Optional fourth argument lists the tracks, e.g. 2,0.
const [url = 'http://127.0.0.1:4173', directory = 'output/live-cadence', seconds = '18', courses = '0,2'] = process.argv.slice(2);
const race = seconds === 'race';
const duration = race ? 300000 : Number(seconds)*1000;
const seed = race ? 1986 : undefined;
const tracks = courses.split(',').map(Number);
assert.ok(tracks.every(i=>i===0 || i===2));
assert.ok(Number.isFinite(duration) && duration >= 3000);
await mkdir(directory, {recursive:true});
const browser = await launchChromium({
  headless:true, channel:process.env.SORA_CHROMIUM_CHANNEL || 'chromium', timeout:180000,
  args:['--use-angle=metal','--disable-gpu-shader-disk-cache','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],
});

function summary(frames) {
  const intervals = frames.slice(1).map(({at},i)=>at-frames[i].at).sort((a,b)=>a-b);
  const percentile = p => +intervals[Math.ceil(intervals.length*p)-1].toFixed(2);
  const start = frames[0], end = frames.at(-1);
  return {
    fps: +(intervals.length * 1000 / (end.at - start.at)).toFixed(2),
    medianMs: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99), maxMs: percentile(1),
    intervals:intervals.length, missed:intervals.filter(v=>v>25).length,
    metres:Math.round((end.p-start.p)/1000),
  };
}

try {
  for (const track of tracks) {
    const page = await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message.slice(0,320)));
    page.on('console',m=>{
      if (m.text().startsWith('Crossed ')) console.log(m.text());
      if (m.type()==='error' || m.text().includes('Keeping the') || /GL_INVALID_|WebGL: INVALID_/.test(m.text()))
        errors.push(m.text().slice(0,320));
    });
    page.setDefaultTimeout(240000);
    await page.addInitScript(seed=>{
      window.__soraInputProbe = [];
      if (seed!==undefined) window.__soraInputProbe.practiceSeed = seed;
      window.slowTasks = [];
      if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
        new PerformanceObserver(entries=>{
          for (const task of entries.getEntries()) window.slowTasks.push([task.startTime,task.duration]);
        }).observe({type:'longtask'});
      }
      document.addEventListener('webglcontextlost',()=>console.error('WebGL context lost'),true);
    },seed);
    const target = new URL(url);
    target.searchParams.set('picture','real');
    await page.goto(target.href, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.soraCars && window.render_game_to_text);
    await page.evaluate(id=>{
      window.soraCars.setTrack(id);
      window.soraCars.startPractice();
    },track);
    await page.waitForFunction(()=>{
      const s = JSON.parse(window.render_game_to_text());
      if (s.graphics.status==='failed') throw new Error(s.graphics.message);
      return s.mode==='race' && s.graphics.status==='ready' && !s.graphics.preparing && document.fonts.status==='loaded';
    },null,{polling:200});

    const info = await page.evaluate(()=>{
      window.__soraReal.configure('pipeline',{scale:1});
      const canvas = document.querySelector('#race-canvas');
      const world = document.querySelector('.race-world');
      const gl = world?.getContext('webgl2');
      const details = gl?.getExtension('WEBGL_debug_renderer_info');
      // timeOrigin + frames[i].at aligns a draw with the system GPU log
      // without polling the host or reading back WebGL during the drive.
      return {track:JSON.parse(window.render_game_to_text()).track, timeOrigin:performance.timeOrigin,
        size:[canvas.width,canvas.height],scale:window.__soraReal.options().pipeline.scale,
        direct:!!world,worldSize:world && [world.width,world.height],
        gpu:details ? gl.getParameter(details.UNMASKED_RENDERER_WEBGL) : undefined,
        multiDraw:!!gl?.getExtension('WEBGL_multi_draw'), ...canvas.dataset};
    });
    assert.equal(info.renderStyle,'real');
    assert.equal(info.renderer,'webgl-3d');
    assert.deepEqual(info.size,[1440,810]);
    if (race) assert.deepEqual(info.worldSize,info.size);
    assert.equal(info.scale,1);
    for (const asset of ['shaderAsset','carAsset','sceneryAsset','understoryAsset','lightingAsset','groundAsset'])
      assert.equal(info[asset],'detailed',asset);

    if (!race) await page.keyboard.down('ArrowUp');
    const load = loadavg();
    const {frames,course,slowTasks,finish,finalScale,glError} = await page.evaluate(({ms,race})=>new Promise((resolve,reject)=>{
      const trace = window.__soraInputProbe, start = performance.now();
      const course = trace.find(event=>event.k==='course');
      if (race && !course) return reject(Error('Missing practice AI probe'));
      const frames = [];
      let n = 0, at, began, green, tick = 0, lap = 0;
      const app = document.querySelector('#app');
      const world = document.querySelector('.race-world'), hud = document.querySelector('#race-canvas');
      const done = () => {
        // Failed draws can leave a plausible frame and only a WebGL warning.
        // Query once after the last timestamp, never in the timed loop.
        const glError = world?.getContext('webgl2')?.getError();
        const state = JSON.parse(window.render_game_to_text());
        resolve({frames,course,glError,slowTasks:window.slowTasks,finalScale:window.__soraReal.options().pipeline.scale,
          finish:{tick:state.tick,progress:state.player.progress,finishTick:state.player.finishTick,dnf:state.player.dnf}});
      };
      function sample() {
        if (document.hidden || performance.now()-start > ms+50000) return reject(Error('Lost live race'));
        while (n<trace.length) {
          const event = trace[n++];
          if (event.k==='f') { at = event.at; began = event.now; }
          if (event.k==='t') tick = event.tick;
          if (event.k!=='d' || tick<1 || at===undefined) continue;
          if (race && (!world.isConnected || world.width!==1440 || world.height!==810 ||
              hud.dataset.renderer!=='webgl-3d' || hud.dataset.renderStyle!=='real' || hud.dataset.shaderAsset!=='detailed'))
            return reject(Error('Race lost the direct, full-resolution Real renderer'));
          green ??= at;
          if (!race && at-green<1000) continue;
          // The sample callback follows the game's callback on the same
          // animation frame. This measures main-thread time including
          // submission and any blocking, not GPU execution time.
          frames.push({at,tick,p:event.p, callbackStart:began, sampledAt:performance.now()});
          if (race) {
            if (event.p >= (lap+1)*course.lap) {
              lap++;
              console.log('Crossed '+lap+' / '+course.laps+' at '+event.p+' mm, '+frames.length+' frames');
              if (lap===course.laps) return done();
            }
          } else if (at-frames[0].at>=ms) return done();
        }
        // A finish can switch to results inside the final tick, without
        // presenting another driving pose after crossing the line.
        if (race && tick>0 && app.dataset.view!=='race') return done();
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }),{ms:duration,race});
    const endLoad = loadavg();
    if (!race) await page.keyboard.up('ArrowUp');
    const overall = summary(frames);
    const lastGrid = frames.findIndex(v=>v.at-frames[0].at>=6000);
    const grid = summary(lastGrid<0 ? frames : frames.slice(0,lastGrid+1));
    assert.ok(overall.metres>10);
    const laps=[];
    if (race) {
      let start=0;
      for (let i=1; i<=course.laps; ++i) {
        const cross=frames.findIndex(v=>v.p>=course.lap*i);
        const end=cross<0 ? frames.length-1 : cross;
        if (end<=start) break;
        laps.push(summary(frames.slice(start,end+1)));
        start=end;
      }
    }
    // Analyse only once the last draw has been recorded.
    const pacing = lapPacing(frames);
    if (info.direct && glError !== 0) errors.push('WebGL error after final draw: ' + glError);
    assert.equal(pacing.missed, overall.missed);
    console.log(info.track, {overall,grid,laps,pacing,finish,load,endLoad,errors});
    const path = resolve(directory, 'track-'+track);
    await writeFile(path+'.json',JSON.stringify({info,overall,grid,laps,pacing,course,finish,slowTasks,frames,errors,load,endLoad,browser:browser.version()},null,2));
    assert.equal(finalScale,1);
    if (race) {
      assert.equal(course.seed,seed);
      assert.equal(course.laps,3);
      assert.equal(laps.length,course.laps);
      assert.ok(!finish.dnf && finish.finishTick>0 && finish.progress>=course.lap*course.laps);
      assert.ok(frames[0].p<=0 && frames.at(-1).p>=course.lap*course.laps-4000);
    }
    await page.screenshot({path:path+'.png'});
    // Verify the actual live layers, a single-canvas export and a resize.
    // Keep all readbacks outside the measured run.
    if (info.direct && !race) {
      const originalCamera = await page.evaluate(()=>JSON.parse(window.render_game_to_text()).camera);
      await page.keyboard.press('c');
      await page.waitForFunction(old=>JSON.parse(window.render_game_to_text()).camera!==old,originalCamera);
      await page.setViewportSize({width:1120,height:700});
      await page.waitForFunction(()=>{
        const world = document.querySelector('.race-world'), hud = document.querySelector('#race-canvas');
        return world && hud.width===1120 && hud.height===700 && world.width===hud.width && world.height===hud.height;
      });
      const png = await page.evaluate(()=>window.soraCars.captureFrame());
      assert.ok(png.startsWith('data:image/png;base64,') && png.length>100000);
      await writeFile(path+'-camera.png',Buffer.from(png.split(',')[1],'base64'));
      await page.waitForFunction(()=>document.querySelectorAll('.race-world').length===1);
      await page.evaluate(()=>window.advanceTime(16));
      assert.equal(await page.locator('.race-world').count(),0);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
