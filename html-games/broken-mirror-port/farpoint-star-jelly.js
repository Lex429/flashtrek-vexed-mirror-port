/* A visiting Farpoint Star Jelly on the Sol flight chart between Earth and the Moon. */
(() => {
  'use strict';

  const site = {x:340, y:-25};
  const approachRadius = 200;
  const encounterRadius = 1050;
  const tile = 136, columns = 15, fps = 25;
  const pulseFrames = 100, sharedFrames = 28, saucerFrame = 201;
  const pulseSeconds = pulseFrames / fps;
  const transformSeconds = 6.4;
  const spriteSize = 152;
  let art = null, loading = false, retryAt = 0;

  function prepare() {
    if (art || loading || performance.now() < retryAt) return;
    loading = true;
    window.vexedFlightAssets.loadImage('assets/space/farpoint-star-jelly.webp')
      .then(image => { art = image; })
      .catch(() => { retryAt = performance.now() + 5000; })
      .finally(() => { loading = false; });
  }

  function advance(state, dt) {
    if (state.system !== 1) {
      if (state.farpointJelly) delete state.farpointJelly;
      return;
    }
    if (state.landed || !(dt > 0)) return;
    const ship = window.vexedSolFlight.shipPosition(state);
    const distance = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (distance > encounterRadius) {
      if (state.farpointJelly) delete state.farpointJelly;
      return;
    }
    prepare();
    if (!art) return;
    const visit = state.farpointJelly ||= {phase:'jelly', seconds:0};
    if (visit.phase === 'saucer') return;
    if (visit.phase === 'jelly' && distance <= approachRadius) visit.phase = 'approached';
    if (visit.phase === 'approached' && visit.seconds < sharedFrames / fps) visit.phase = 'changing';
    visit.seconds += dt;
    if (visit.phase === 'changing') {
      if (visit.seconds >= transformSeconds) {
        visit.phase = 'saucer';
        visit.seconds = transformSeconds;
      }
    } else {
      // A late approach finishes the current pulse before entering the matching first morph frame.
      visit.seconds %= pulseSeconds;
    }
  }

  function paint(ctx, state, view) {
    const visit = state.farpointJelly;
    if (state.system !== 1 || !visit || !art) return;
    const x = view.cx + (site.x - view.cameraX) * view.zoom;
    const y = view.cy + (site.y - view.cameraY) * view.zoom;
    const size = spriteSize * view.zoom, half = size / 2;
    if (x + half < 0 || x - half > view.w || y + half + 14 < 0 || y - half > view.h) return;
    let frame = Math.floor(visit.seconds * fps);
    if (visit.phase === 'saucer') frame = saucerFrame;
    else if (view.reducedMotion) frame = visit.phase === 'changing' && visit.seconds >= transformSeconds / 2 ? saucerFrame : 0;
    else if (visit.phase === 'changing' && frame >= sharedFrames)
      frame = Math.min(saucerFrame, pulseFrames + frame - sharedFrames);

    ctx.drawImage(art, (frame % columns) * tile, Math.floor(frame / columns) * tile,
      tile, tile, x - half, y - half, size, size);
    ctx.save();
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#080613';
    ctx.shadowBlur = 3;
    ctx.fillStyle = '#d8cff6';
    ctx.fillText('Farpoint Star Jelly', x, y + half + 9);
    ctx.restore();
  }

  window.nativeFarpointJelly = Object.freeze({advance, paint});
})();
