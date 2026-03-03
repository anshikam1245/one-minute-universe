/**
 * scenes.js
 * ============================================================
 * Scene definitions for the One Minute Universe experience.
 *
 * Each scene is an object with:
 *   name        {string}   - display label
 *   init(ctx, w, h)        - called once when scene begins
 *   update(ctx, w, h, state) - called every frame
 *   destroy()              - cleanup on scene end
 *
 * The `state` object passed to update() contains:
 *   state.time      {number}  - seconds elapsed in scene
 *   state.progress  {number}  - 0..1 (0 = start, 1 = 60s)
 *   state.mouse     {x, y}    - cursor position (logical px)
 *   state.pulses    {Array}   - active StarPulse instances
 *   state.ending    {boolean} - true when last ~8s of collapse
 *
 * Rendering layer contract (all scenes follow this stack):
 *   1. Background depth layer  - void gradient, distant star field
 *   2. Mid object layer        - primary scene subject
 *   3. Foreground particle layer - dust, debris, atmospheric motes
 *   4. Light / glow effects   - bloom, halos, lens softening
 *
 * Time evolution: each scene reads `progress` (0..1) to shift
 * intensity, color temperature, or animation speed over the
 * 60-second window.
 * ============================================================
 */

'use strict';

/* ----------------------------------------------------------
   SCENE REGISTRY
   ---------------------------------------------------------- */

const SCENES = {
  moon:           SceneMoon,
  sun:            SceneSun,
  milkyway:       SceneMilkyWay,
  solarsystem:    SceneSolarSystem,
  earthorbit:     SceneEarthOrbit,
  constellations: SceneConstellations,
  galaxycluster:  SceneGalaxyCluster,
};

/* ----------------------------------------------------------
   SHARED INTERNAL UTILITY
   drawBloomCircle — renders a soft radial glow.
   colorInner / colorOuter must contain the placeholder __A__
   which is replaced with the alpha value at draw time.
   ---------------------------------------------------------- */

function drawBloomCircle(ctx, x, y, radius, colorInner, colorOuter, alpha) {
  if (radius <= 0 || alpha <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colorInner.replace('__A__', String(alpha)));
  g.addColorStop(1, colorOuter.replace('__A__', '0'));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/* ============================================================
   SCENE: MOON
   Layer stack:
     1. Star field (260 stars with twinkle)
     2. Atmospheric halo + moon body with procedural surface noise
     3. Cloud wisp system (10 wisps drifting L->R)
     4. Foreground dust motes (55 particles)
   Time evolution:
     - Light direction rotates 30 degrees over 60 seconds,
       shifting the terminator and crater shadows.
     - Camera floats in a slow sinusoidal Lissajous path.
   ============================================================ */

function SceneMoon() {
  let stars       = [];
  let clouds      = [];
  let craters     = [];
  let dustMotes   = [];
  let surfaceDots = [];

  function init(ctx, w, h) {
    stars = [];
    for (let i = 0; i < 260; i++) {
      stars.push(new Star(
        rand(0, w), rand(0, h),
        rand(0.3, 1.5), rand(0.1, 0.35), rand(0.08, 0.55)
      ));
    }

    // Crater definitions using normalised polar coords
    craters = [];
    for (let i = 0; i < 18; i++) {
      craters.push({
        normDist:  rand(0, 0.78),
        normAngle: rand(0, Math.PI * 2),
        r:         rand(0.03, 0.13),  // fraction of moonR
        depth:     rand(0.3, 0.7),
      });
    }

    // Surface noise: many tiny dots baked at init time
    surfaceDots = [];
    for (let i = 0; i < 420; i++) {
      surfaceDots.push({
        normAngle: rand(0, Math.PI * 2),
        normDist:  rand(0, 0.97),
        size:      rand(0.5, 2.2),
        bright:    rand(-0.08, 0.08),
      });
    }

    // Cloud wisps with random starting x spread
    clouds = [];
    for (let i = 0; i < 10; i++) {
      clouds.push(_makeCloud(w, h, rand(0, w)));
    }

    // Foreground floating dust motes
    dustMotes = [];
    for (let i = 0; i < 55; i++) {
      dustMotes.push(_makeDust(w, h));
    }
  }

  function _makeCloud(w, h, startX) {
    return {
      x:       startX !== undefined ? startX : rand(-220, w + 220),
      y:       rand(h * 0.02, h * 0.95),
      vx:      rand(0.06, 0.20),
      opacity: rand(0.04, 0.14),
      width:   rand(100, 380),
      height:  rand(14, 55),
    };
  }

  function _makeDust(w, h) {
    return {
      x:       rand(0, w),
      y:       rand(0, h),
      vx:      rand(-0.06, 0.06),
      vy:      rand(-0.04, -0.12),
      size:    rand(0.4, 1.2),
      opacity: rand(0.04, 0.18),
      life:    rand(0, 1),
      maxLife: rand(0.5, 1.0),
    };
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;

    // Slow Lissajous camera float + mouse parallax
    const camDx = Math.sin(time * 0.07)  * 8  + (mouse.x / w - 0.5) * 14;
    const camDy = Math.cos(time * 0.053) * 6  + (mouse.y / h - 0.5) * 9;
    const moonX = w * 0.5 + camDx;
    const moonY = h * 0.48 + camDy;
    const moonR = Math.min(w, h) * 0.27;

    // Light direction rotates slowly, shifting the terminator
    const lightAngle = Math.PI * 0.75 + progress * Math.PI * 0.3;
    const lightDx    = Math.cos(lightAngle);
    const lightDy    = Math.sin(lightAngle);

    // --- Layer 1: void background + star field ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.06 : 0.18})`;
    ctx.fillRect(0, 0, w, h);

    for (const s of stars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,212,238,${s.currentOpacity(time) * fade})`;
      ctx.fill();
    }

    // --- Layer 2: atmospheric halo ---
    const haloGrad = ctx.createRadialGradient(moonX, moonY, moonR * 0.9, moonX, moonY, moonR * 1.6);
    haloGrad.addColorStop(0, `rgba(190,205,255,${0.10 * fade})`);
    haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Moon body — highlight moves with light direction
    const hlX = moonX + lightDx * moonR * 0.28;
    const hlY = moonY + lightDy * moonR * 0.28;
    const moonGrad = ctx.createRadialGradient(hlX, hlY, moonR * 0.05, moonX, moonY, moonR);
    moonGrad.addColorStop(0,    `rgba(218,222,235,${fade})`);
    moonGrad.addColorStop(0.55, `rgba(155,160,178,${fade})`);
    moonGrad.addColorStop(1,    `rgba(72, 75, 95, ${fade})`);
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fillStyle = moonGrad;
    ctx.fill();

    // Clip subsequent surface drawing to moon disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.clip();

    const rotAngle = time * 0.012;

    // Surface noise dots — lit by light direction
    for (const d of surfaceDots) {
      const rx = d.normDist * moonR * Math.cos(d.normAngle + rotAngle);
      const ry = d.normDist * moonR * Math.sin(d.normAngle + rotAngle);
      if (Math.hypot(rx, ry) >= moonR) continue;

      const nx  = rx / moonR;
      const ny  = ry / moonR;
      const lit = clamp((nx * lightDx + ny * lightDy) * 0.5 + 0.7, 0.15, 1.0);
      const base = 130 + d.bright * 60;
      const c   = Math.round(base * lit);

      ctx.beginPath();
      ctx.arc(moonX + rx, moonY + ry, d.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${c},${c},${c + 8},${0.35 * fade})`;
      ctx.fill();
    }

    // Craters — shadow + lit rim
    for (const cr of craters) {
      const rx  = cr.normDist * moonR * Math.cos(cr.normAngle + rotAngle);
      const ry  = cr.normDist * moonR * Math.sin(cr.normAngle + rotAngle);
      if (Math.hypot(rx, ry) + cr.r * moonR >= moonR * 0.95) continue;

      const cx2 = moonX + rx;
      const cy2 = moonY + ry;
      const cr2 = cr.r * moonR;

      ctx.beginPath();
      ctx.arc(cx2, cy2, cr2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(30,30,48,${cr.depth * 0.55 * fade})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx2 - lightDx * cr2 * 0.35, cy2 - lightDy * cr2 * 0.35, cr2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(220,224,240,${0.22 * fade})`;
      ctx.lineWidth   = 0.7;
      ctx.stroke();
    }

    // Cloud wisps
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i];
      cloud.x += cloud.vx;
      if (cloud.x > w + 300) clouds[i] = _makeCloud(w, h, -300);

      const cg = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.width * 0.5);
      cg.addColorStop(0, `rgba(240,243,255,${cloud.opacity * fade})`);
      cg.addColorStop(1, 'rgba(240,243,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cloud.x, cloud.y, cloud.width * 0.5, cloud.height * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Terminator shadow — gradated crescent on non-lit side
    const termX    = moonX - lightDx * moonR * 0.18;
    const termY    = moonY - lightDy * moonR * 0.18;
    const termGrad = ctx.createRadialGradient(termX, termY, moonR * 0.42, termX, termY, moonR * 1.05);
    termGrad.addColorStop(0,   `rgba(0,0,8,${0.72 * fade})`);
    termGrad.addColorStop(0.5, `rgba(0,0,8,${0.28 * fade})`);
    termGrad.addColorStop(1,   'rgba(0,0,8,0)');
    ctx.fillStyle = termGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // --- Layer 3 & 4: foreground dust motes ---
    for (let i = 0; i < dustMotes.length; i++) {
      const dm = dustMotes[i];
      dm.x    += dm.vx;
      dm.y    += dm.vy;
      dm.life += 0.0015;
      if (dm.life >= dm.maxLife || dm.y < -10) {
        dustMotes[i]   = _makeDust(w, h);
        dustMotes[i].y = h + 5;
      }
      const lf = Math.sin((dm.life / dm.maxLife) * Math.PI);
      ctx.beginPath();
      ctx.arc(dm.x, dm.y, dm.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(210,218,240,${dm.opacity * lf * fade})`;
      ctx.fill();
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Moon', init, update, destroy };
}

/* ============================================================
   SCENE: SUN
   Layer stack:
     1. Deep space background + outer heat haze
     2. Three corona ring sets (different speeds/lengths)
     3. Arc solar flares from limb
     4. Sun body with three-pass convection cells
     5. Solar wind particles streaming radially outward
   Time evolution:
     - Sun "breathes": radius oscillates ~1.8% every ~10s.
     - Flare frequency and height subtly increase past 30s.
     - Solar wind density increases toward 60s.
   ============================================================ */

function SceneSun() {
  let coronaRings = [];
  let flares      = [];
  let solarWind   = [];
  let plasmaAngle = 0;

  function init(ctx, w, h) {
    coronaRings = [
      _makeCorona(28, 0.14, 0.32, 0.010),
      _makeCorona(20, 0.32, 0.55, 0.018),
      _makeCorona(14, 0.55, 0.90, 0.026),
    ];

    flares = [];
    for (let i = 0; i < 5; i++) flares.push(_makeFlare());

    solarWind = [];
    for (let i = 0; i < 120; i++) solarWind.push(_makeSolarWind());
  }

  function _makeCorona(count, minLen, maxLen, speed) {
    const rays = [];
    for (let i = 0; i < count; i++) {
      rays.push({
        baseAngle: (i / count) * Math.PI * 2,
        len:       rand(minLen, maxLen),
        phase:     rand(0, Math.PI * 2),
        wobble:    rand(0.4, 1.2),
        width:     rand(0.8, 2.5),
      });
    }
    return { rays, speed, offset: rand(0, Math.PI * 2) };
  }

  function _makeFlare() {
    return {
      angle:   rand(0, Math.PI * 2),
      height:  rand(0.14, 0.35),
      life:    0,
      maxLife: rand(0.5, 1.0),
      speed:   rand(0.004, 0.012),
      width:   rand(2, 5),
    };
  }

  function _makeSolarWind() {
    const angle = rand(0, Math.PI * 2);
    return {
      angle,
      dist:    rand(0.85, 1.1),
      speed:   rand(0.4, 1.2),
      size:    rand(0.5, 1.8),
      opacity: rand(0.05, 0.22),
      life:    rand(0, 1),
    };
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;

    // Breathing radius
    const breathe = 1 + Math.sin(time * 0.65) * 0.018;
    const sunX    = w * 0.5 + (mouse.x / w - 0.5) * 18;
    const sunY    = h * 0.5 + (mouse.y / h - 0.5) * 12;
    const sunR    = Math.min(w, h) * 0.21 * breathe;

    plasmaAngle += 0.006;

    // --- Layer 1: deep space + outer heat haze ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.08 : 0.20})`;
    ctx.fillRect(0, 0, w, h);

    const hazeGrad = ctx.createRadialGradient(sunX, sunY, sunR, sunX, sunY, sunR * 4.5);
    hazeGrad.addColorStop(0,   `rgba(255,140,20,${0.06 * fade})`);
    hazeGrad.addColorStop(0.4, `rgba(180, 60,10,${0.03 * fade})`);
    hazeGrad.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.fillStyle = hazeGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 4.5, 0, Math.PI * 2);
    ctx.fill();

    // --- Layer 2: three corona passes ---
    for (const ring of coronaRings) {
      ring.offset += ring.speed;
      for (const ray of ring.rays) {
        const angle   = ray.baseAngle + ring.offset;
        const lenMult = ray.len + Math.sin(time * ray.wobble + ray.phase) * 0.06;
        const len     = sunR * lenMult;
        const x1      = sunX + Math.cos(angle) * sunR * 0.97;
        const y1      = sunY + Math.sin(angle) * sunR * 0.97;
        const x2      = sunX + Math.cos(angle) * (sunR + len);
        const y2      = sunY + Math.sin(angle) * (sunR + len);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(255,200,70,${rand(0.05, 0.22) * fade})`;
        ctx.lineWidth   = ray.width;
        ctx.stroke();
      }
    }

    // Solar flares — frequency increases past progress 0.5
    const flareSpeed = 1 + progress * 0.6;
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i];
      f.life += f.speed * flareSpeed;
      if (f.life >= f.maxLife) { flares[i] = _makeFlare(); continue; }

      const lf    = Math.sin((f.life / f.maxLife) * Math.PI);
      const fH    = sunR * f.height;
      const s1x   = sunX + Math.cos(f.angle) * sunR * 0.92;
      const s1y   = sunY + Math.sin(f.angle) * sunR * 0.92;
      const peakX = sunX + Math.cos(f.angle + 0.45) * (sunR + fH);
      const peakY = sunY + Math.sin(f.angle + 0.45) * (sunR + fH);
      const s2x   = sunX + Math.cos(f.angle + 0.9) * sunR * 0.92;
      const s2y   = sunY + Math.sin(f.angle + 0.9) * sunR * 0.92;

      ctx.beginPath();
      ctx.moveTo(s1x, s1y);
      ctx.quadraticCurveTo(peakX, peakY, s2x, s2y);
      ctx.strokeStyle = `rgba(255,150,30,${lf * 0.65 * fade})`;
      ctx.lineWidth   = f.width;
      ctx.stroke();

      drawBloomCircle(ctx, peakX, peakY, fH * 0.4,
        'rgba(255,200,80,__A__)', 'rgba(255,100,0,__A__)', lf * 0.28 * fade);
    }

    // --- Layer 3: sun body with multi-scale convection ---
    const sunGrad = ctx.createRadialGradient(
      sunX - sunR * 0.12, sunY - sunR * 0.12, sunR * 0.04,
      sunX, sunY, sunR
    );
    sunGrad.addColorStop(0,    `rgba(255,255,180,${fade})`);
    sunGrad.addColorStop(0.28, `rgba(255,210, 50,${fade})`);
    sunGrad.addColorStop(0.65, `rgba(235,120, 20,${fade})`);
    sunGrad.addColorStop(1,    `rgba(180, 45, 10,${fade})`);
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fillStyle = sunGrad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();

    const cellSets = [
      { count: 22, minR: 0.05, maxR: 0.16, alpha: 0.18 },
      { count: 12, minR: 0.12, maxR: 0.28, alpha: 0.12 },
      { count:  7, minR: 0.22, maxR: 0.40, alpha: 0.08 },
    ];
    for (const cs of cellSets) {
      for (let i = 0; i < cs.count; i++) {
        const cellAngle = (i / cs.count) * Math.PI * 2 + plasmaAngle * (1 + cs.minR);
        const dist      = rand(0.05, 0.88) * sunR;
        const ccx       = sunX + Math.cos(cellAngle) * dist;
        const ccy       = sunY + Math.sin(cellAngle) * dist;
        const cr        = rand(cs.minR, cs.maxR) * sunR;
        const cg        = ctx.createRadialGradient(ccx, ccy, 0, ccx, ccy, cr);
        cg.addColorStop(0, `rgba(255,245,120,${rand(cs.alpha, cs.alpha * 2) * fade})`);
        cg.addColorStop(1, 'rgba(255,180,0,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(ccx, ccy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Central specular hotspot
    drawBloomCircle(ctx,
      sunX - sunR * 0.1, sunY - sunR * 0.1, sunR * 0.35,
      'rgba(255,255,230,__A__)', 'rgba(255,240,100,__A__)', 0.18 * fade);

    // --- Layer 4: solar wind particles ---
    const windDensity = 1 + progress * 0.5; // more particles near end
    for (let i = 0; i < solarWind.length; i++) {
      const sw  = solarWind[i];
      sw.dist  += sw.speed * 0.012 * windDensity;
      sw.life  += 0.008;
      if (sw.dist > 3.5 || sw.life > 1) solarWind[i] = _makeSolarWind();

      const sx = sunX + Math.cos(sw.angle) * sw.dist * sunR;
      const sy = sunY + Math.sin(sw.angle) * sw.dist * sunR;
      const lf = Math.max(0, 1 - sw.dist / 3.5);

      ctx.beginPath();
      ctx.arc(sx, sy, sw.size * lf, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,200,80,${sw.opacity * lf * fade})`;
      ctx.fill();
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Sun', init, update, destroy };
}

/* ============================================================
   SCENE: MILKY WAY
   Layer stack:
     1. Void background + galactic band gradient
     2. Four nebula fog blobs (shift hue over time)
     3. Four star layers at different parallax speeds
     4. Hero foreground stars with bloom glow
   Time evolution:
     - Nebula intensity peaks at ~30s (sin curve on progress).
     - Field drifts diagonally (down-right) across 60 seconds.
   ============================================================ */

function SceneMilkyWay() {
  let layers      = [];
  let heroStars   = [];
  let nebulaSeeds = [];

  function init(ctx, w, h) {
    layers = [
      _buildLayer(500, 0.25, 0.35, w, h),
      _buildLayer(300, 0.55, 0.55, w, h),
      _buildLayer(160, 0.95, 0.80, w, h),
      _buildLayer(60,  1.60, 1.00, w, h),
    ];

    heroStars = [];
    for (let i = 0; i < 18; i++) {
      heroStars.push({
        x: rand(0, w), y: rand(0, h),
        r: rand(1.4, 3.0),
        op: rand(0.55, 0.95),
        twinkleOffset: rand(0, Math.PI * 2),
        twinkleSpeed:  rand(0.2, 0.7),
      });
    }

    nebulaSeeds = [
      { fx:0.30, fy:0.42, rx:0.28, ry:0.18, r:60,  g:30,  b:120, maxAlpha:0.10 },
      { fx:0.65, fy:0.35, rx:0.22, ry:0.14, r:20,  g:50,  b:140, maxAlpha:0.09 },
      { fx:0.50, fy:0.60, rx:0.35, ry:0.20, r:80,  g:20,  b:100, maxAlpha:0.07 },
      { fx:0.18, fy:0.70, rx:0.15, ry:0.10, r:40,  g:80,  b:160, maxAlpha:0.06 },
    ];
  }

  function _buildLayer(count, maxSize, maxOpacity, w, h) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push(new Star(
        rand(0, w), rand(0, h),
        rand(0.15, maxSize), rand(0.01, 0.12), rand(0.04, maxOpacity)
      ));
    }
    return arr;
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade       = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;
    const nebulaPeak = Math.sin(progress * Math.PI) * 0.7 + 0.3;
    const driftX     = progress * w * 0.08;
    const driftY     = progress * h * 0.04;

    // --- Layer 1: background ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.08 : 0.22})`;
    ctx.fillRect(0, 0, w, h);

    const bandGrad = ctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
    bandGrad.addColorStop(0,    'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.15, `rgba(40,30,85, ${0.16 * fade})`);
    bandGrad.addColorStop(0.45, `rgba(65,45,115,${0.28 * fade})`);
    bandGrad.addColorStop(0.70, `rgba(50,35,95, ${0.18 * fade})`);
    bandGrad.addColorStop(1,    'rgba(0,0,0,0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, 0, w, h);

    // --- Layer 2: nebula blobs ---
    for (const nb of nebulaSeeds) {
      const nx = nb.fx * w + driftX * 0.3;
      const ny = nb.fy * h + driftY * 0.3;
      const rw = nb.rx * w;
      const rh = nb.ry * h;

      ctx.save();
      ctx.scale(1, rh / rw);
      const ng = ctx.createRadialGradient(nx, ny * (rw / rh), 0, nx, ny * (rw / rh), rw);
      ng.addColorStop(0, `rgba(${nb.r},${nb.g},${nb.b},${nb.maxAlpha * nebulaPeak * fade})`);
      ng.addColorStop(1, `rgba(${nb.r},${nb.g},${nb.b},0)`);
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny * (rw / rh), rw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- Layer 3: star field layers with parallax + drift ---
    const parallax = [0.002, 0.005, 0.012, 0.022];
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      const pf    = parallax[li];
      const ox    = (mouse.x - w * 0.5) * pf - driftX * (pf * 3);
      const oy    = (mouse.y - h * 0.5) * pf - driftY * (pf * 3);

      for (const s of layer) {
        const op = s.currentOpacity(time) * fade;
        const sx = ((s.x + ox % w) + w) % w;
        const sy = ((s.y + oy % h) + h) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = li >= 2
          ? `rgba(240,246,255,${op})`
          : `rgba(200,212,245,${op})`;
        ctx.fill();
      }
    }

    // --- Layer 4: hero foreground stars with bloom ---
    for (const hs of heroStars) {
      const tw  = Math.sin(time * hs.twinkleSpeed + hs.twinkleOffset);
      const op  = clamp(hs.op + tw * 0.15, 0, 1) * fade;
      const blm = hs.r * (3 + Math.abs(tw) * 2);
      drawBloomCircle(ctx, hs.x, hs.y, blm,
        'rgba(240,248,255,__A__)', 'rgba(200,220,255,__A__)', op * 0.35);
      ctx.beginPath();
      ctx.arc(hs.x, hs.y, hs.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${op})`;
      ctx.fill();
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Milky Way', init, update, destroy };
}

/* ============================================================
   SCENE: SOLAR SYSTEM
   Layer stack:
     1. Star field (200 background stars)
     2. Orbit ellipses + asteroid belt between Mars/Jupiter
     3. Sun with animated corona rays
     4. Seven planets with depth-sorted glow and shadow
   Time evolution:
     - Camera drifts in a slow ellipse, creating a subtle
       zoom/pan feeling over the 60 seconds.
     - Asteroid belt density constant; rotation varies.
   ============================================================ */

function SceneSolarSystem() {
  const PLANET_DEFS = [
    { name:'Mercury', orbitF:0.11, size:3,   speed:2.40, color:'#b0b0b8' },
    { name:'Venus',   orbitF:0.17, size:5,   speed:1.80, color:'#d4a96a' },
    { name:'Earth',   orbitF:0.24, size:5.5, speed:1.40, color:'#4a8fc0' },
    { name:'Mars',    orbitF:0.31, size:4,   speed:1.00, color:'#c0604a' },
    { name:'Jupiter', orbitF:0.42, size:11,  speed:0.50, color:'#c4a07a' },
    { name:'Saturn',  orbitF:0.51, size:9,   speed:0.35, color:'#d4b880' },
    { name:'Uranus',  orbitF:0.59, size:7,   speed:0.22, color:'#7ab8cc' },
  ];

  let planets    = [];
  let bgStars    = [];
  let asteroids  = [];
  let coronaRays = [];
  let camAngle   = 0;

  function init(ctx, w, h) {
    const refR = Math.min(w, h) * 0.5;

    planets = PLANET_DEFS.map(def => ({
      ...def,
      orbitR: refR * def.orbitF,
      angle:  rand(0, Math.PI * 2),
    }));

    bgStars = [];
    for (let i = 0; i < 200; i++) {
      bgStars.push(new Star(rand(0,w), rand(0,h), rand(0.3,1.3), rand(0.02,0.1), rand(0.1,0.5)));
    }

    // Asteroid belt between Mars and Jupiter orbit radii
    const innerR = refR * PLANET_DEFS[3].orbitF;
    const outerR = refR * PLANET_DEFS[4].orbitF;
    asteroids = [];
    for (let i = 0; i < 180; i++) {
      asteroids.push({
        r:     rand(innerR * 1.08, outerR * 0.92),
        angle: rand(0, Math.PI * 2),
        speed: rand(0.0004, 0.0010),
        size:  rand(0.4, 1.2),
      });
    }

    coronaRays = [];
    for (let i = 0; i < 24; i++) {
      coronaRays.push({
        angle: (i / 24) * Math.PI * 2,
        len:   rand(0.06, 0.22),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.006, 0.018),
      });
    }
  }

  /** Parse hex color string into [r,g,b] integer array. */
  function hexComponents(hex) {
    return [
      parseInt(hex.slice(1,3),16),
      parseInt(hex.slice(3,5),16),
      parseInt(hex.slice(5,7),16),
    ];
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;

    // Slow elliptical camera drift
    camAngle += 0.003;
    const camDx = Math.cos(camAngle) * 14 + (mouse.x / w - 0.5) * 18;
    const camDy = Math.sin(camAngle * 0.7) * 10 + (mouse.y / h - 0.5) * 12;
    const cx    = w * 0.5 + camDx;
    const cy    = h * 0.5 + camDy;
    const sunR  = 18 + Math.sin(time * 0.6) * 1.5;

    // --- Layer 1: background ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.08 : 0.20})`;
    ctx.fillRect(0, 0, w, h);

    for (const s of bgStars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,212,240,${s.currentOpacity(time) * fade})`;
      ctx.fill();
    }

    // --- Orbit rings ---
    for (const p of planets) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, p.orbitR, p.orbitR * 0.38, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(180,200,240,${0.07 * fade})`;
      ctx.lineWidth   = 0.5;
      ctx.stroke();
    }

    // Asteroid belt
    for (const ast of asteroids) {
      ast.angle += ast.speed;
      const ax = cx + Math.cos(ast.angle) * ast.r;
      const ay = cy + Math.sin(ast.angle) * ast.r * 0.38;
      ctx.beginPath();
      ctx.arc(ax, ay, ast.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(160,155,140,${0.35 * fade})`;
      ctx.fill();
    }

    // --- Layer 2: animated sun ---
    drawBloomCircle(ctx, cx, cy, sunR * 3.5,
      'rgba(255,200,60,__A__)', 'rgba(220,90,10,__A__)', 0.12 * fade);

    for (const ray of coronaRays) {
      ray.angle += ray.speed;
      const len = sunR * (ray.len + Math.sin(time * 1.1 + ray.phase) * 0.04);
      const x1  = cx + Math.cos(ray.angle) * sunR * 0.96;
      const y1  = cy + Math.sin(ray.angle) * sunR * 0.96;
      const x2  = cx + Math.cos(ray.angle) * (sunR + len);
      const y2  = cy + Math.sin(ray.angle) * (sunR + len);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = `rgba(255,210,70,${rand(0.06,0.18) * fade})`;
      ctx.lineWidth   = rand(0.5, 1.8);
      ctx.stroke();
    }

    const sunGrad = ctx.createRadialGradient(cx - sunR * 0.2, cy - sunR * 0.2, 1, cx, cy, sunR);
    sunGrad.addColorStop(0,   `rgba(255,255,210,${fade})`);
    sunGrad.addColorStop(0.5, `rgba(255,210,55, ${fade})`);
    sunGrad.addColorStop(1,   `rgba(230,110,15, ${fade})`);
    ctx.beginPath();
    ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
    ctx.fillStyle = sunGrad;
    ctx.fill();

    // --- Layer 3: planets ---
    for (const p of planets) {
      p.angle += p.speed * 0.005;
      const px = cx + Math.cos(p.angle) * p.orbitR;
      const py = cy + Math.sin(p.angle) * p.orbitR * 0.38;

      // Depth cue: further back = slightly dimmer
      const depthAlpha = (Math.sin(p.angle) > 0) ? 0.92 : 0.65;
      const [r, g, b]  = hexComponents(p.color);

      // Planet glow
      drawBloomCircle(ctx, px, py, p.size * 2.2,
        `rgba(${r},${g},${b},__A__)`, `rgba(${r},${g},${b},__A__)`,
        0.22 * depthAlpha * fade);

      // Planet body
      const pg = ctx.createRadialGradient(px - p.size * 0.25, py - p.size * 0.25, 0.5, px, py, p.size);
      pg.addColorStop(0, `rgba(${Math.min(r+60,255)},${Math.min(g+50,255)},${Math.min(b+40,255)},${depthAlpha * fade})`);
      pg.addColorStop(1, `rgba(${Math.round(r*0.45)},${Math.round(g*0.45)},${Math.round(b*0.45)},${depthAlpha * fade})`);
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fillStyle = pg;
      ctx.fill();

      // Shadow hemisphere
      const sg = ctx.createRadialGradient(px + p.size * 0.38, py + p.size * 0.2, 0, px, py, p.size);
      sg.addColorStop(0.4, 'rgba(0,0,0,0)');
      sg.addColorStop(1,   `rgba(0,0,12,${0.75 * depthAlpha * fade})`);
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fillStyle = sg;
      ctx.fill();

      // Saturn rings
      if (p.name === 'Saturn') {
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, 0.28);
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.3, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(212,186,130,${0.52 * depthAlpha * fade})`;
        ctx.lineWidth   = 3.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 2.8, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(180,160,100,${0.22 * depthAlpha * fade})`;
        ctx.lineWidth   = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Earth moon
      if (p.name === 'Earth') {
        const moonA = time * 1.55;
        const mx    = px + Math.cos(moonA) * 15;
        const my    = py + Math.sin(moonA) * 5.5;
        ctx.beginPath();
        ctx.arc(mx, my, 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(200,205,220,${0.75 * fade})`;
        ctx.fill();
      }
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Solar System', init, update, destroy };
}

/* ============================================================
   SCENE: EARTH ORBIT
   Layer stack:
     1. Star field (280 stars)
     2. Two-pass atmospheric limb halo
     3. Earth surface: ocean shimmer, land, clouds, city lights
     4. Two-pass terminator (penumbra)
     5. ISS-like satellite on inclined orbit
   Time evolution:
     - Globe rotation is continuous.
     - Atmospheric halo brightness subtly breathes.
     - City lights only appear in shadow half.
   ============================================================ */

function SceneEarthOrbit() {
  let bgStars    = [];
  let rotation   = 0;
  let clouds     = [];
  let cityLights = [];

  function init(ctx, w, h) {
    bgStars = [];
    for (let i = 0; i < 280; i++) {
      bgStars.push(new Star(rand(0,w), rand(0,h), rand(0.3,1.4), rand(0.02,0.08), rand(0.08,0.55)));
    }

    clouds = [];
    for (let i = 0; i < 18; i++) {
      clouds.push({
        lat:     rand(-Math.PI / 2.1, Math.PI / 2.1),
        lon:     rand(0, Math.PI * 2),
        size:    rand(0.05, 0.13),
        speed:   rand(0.001, 0.0035),
        opacity: rand(0.12, 0.40),
      });
    }

    // City clusters as normalised lat/lon values
    cityLights = [
      { lat: 0.70, lon: 0.12, brightness: 0.90 },
      { lat: 0.65, lon: 0.15, brightness: 0.75 },
      { lat: 0.80, lon: 0.10, brightness: 0.85 },
      { lat: 0.28, lon: 0.14, brightness: 0.70 },
      { lat: 0.32, lon: 0.18, brightness: 0.65 },
      { lat:-0.15, lon:-0.25, brightness: 0.55 },
      { lat:-0.18, lon:-0.22, brightness: 0.60 },
      { lat: 0.58, lon:-0.20, brightness: 0.50 },
    ];
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;

    const camDx = (mouse.x / w - 0.5) * 18 + Math.sin(time * 0.04) * 6;
    const camDy = (mouse.y / h - 0.5) * 12 + Math.cos(time * 0.033) * 4;
    const cx    = w * 0.5 + camDx;
    const cy    = h * 0.5 + camDy;
    const R     = Math.min(w, h) * 0.27;

    rotation += 0.0025;

    // Atmospheric halo breathes slightly
    const haloBreath = 1 + Math.sin(time * 0.4) * 0.015;

    // --- Layer 1: stars ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.07 : 0.18})`;
    ctx.fillRect(0, 0, w, h);

    for (const s of bgStars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,214,238,${s.currentOpacity(time) * fade})`;
      ctx.fill();
    }

    // --- Layer 2: two-pass atmospheric halo ---
    const outerHalo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.35 * haloBreath);
    outerHalo.addColorStop(0,   `rgba(30,100,220,${0.28 * fade})`);
    outerHalo.addColorStop(0.5, `rgba(15, 55,150,${0.12 * fade})`);
    outerHalo.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.35 * haloBreath, 0, Math.PI * 2);
    ctx.fill();

    const innerHalo = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.12);
    innerHalo.addColorStop(0,   `rgba(80,160,255,${0.45 * fade})`);
    innerHalo.addColorStop(0.6, `rgba(40, 90,200,${0.12 * fade})`);
    innerHalo.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.fillStyle = innerHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // --- Layer 3: Earth surface (clipped) ---
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // Ocean base
    const earthGrad = ctx.createRadialGradient(cx - R * 0.12, cy - R * 0.12, R * 0.04, cx, cy, R);
    earthGrad.addColorStop(0,   `rgba(30, 95,200,${fade})`);
    earthGrad.addColorStop(0.55,`rgba(18, 68,160,${fade})`);
    earthGrad.addColorStop(1,   `rgba( 8, 35, 90,${fade})`);
    ctx.fillStyle = earthGrad;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Ocean shimmer highlights
    for (let i = 0; i < 8; i++) {
      const shimA = rotation * 0.4 + (i / 8) * Math.PI * 2;
      const sx    = cx + Math.cos(shimA) * R * rand(0.1, 0.8);
      const sy    = cy + Math.sin(shimA) * R * rand(0.1, 0.8);
      const sR2   = R * rand(0.05, 0.18);
      const sg    = ctx.createRadialGradient(sx, sy, 0, sx, sy, sR2);
      sg.addColorStop(0, `rgba(60,140,230,${rand(0.04,0.10) * fade})`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sR2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Land masses
    const landPatches = [
      { ox: 0.08, oy:-0.14, rx:0.22, ry:0.18, rot: 0.25 },
      { ox:-0.22, oy: 0.10, rx:0.24, ry:0.20, rot:-0.15 },
      { ox: 0.28, oy: 0.22, rx:0.16, ry:0.12, rot: 0.35 },
      { ox:-0.04, oy: 0.32, rx:0.18, ry:0.10, rot:-0.08 },
      { ox: 0.16, oy: 0.42, rx:0.13, ry:0.08, rot: 0.18 },
      { ox:-0.30, oy:-0.20, rx:0.12, ry:0.09, rot: 0.42 },
    ];
    for (const lp of landPatches) {
      const la  = rotation * 0.8 + lp.rot;
      const lpx = cx + (Math.cos(la) * lp.ox - Math.sin(la) * lp.oy * 0.4) * R;
      const lpy = cy + (Math.sin(la) * lp.ox + Math.cos(la) * lp.oy * 0.4) * R * 0.95;
      const lg  = ctx.createRadialGradient(lpx, lpy, 0, lpx, lpy, R * lp.rx);
      lg.addColorStop(0,   `rgba(50,130,55,${0.75 * fade})`);
      lg.addColorStop(0.6, `rgba(38,100,40,${0.55 * fade})`);
      lg.addColorStop(1,   'rgba(30,80,30,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(lpx, lpy, R * lp.rx, R * lp.ry, la, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cloud layer
    for (const cloud of clouds) {
      cloud.lon += cloud.speed;
      const px = cx + Math.cos(cloud.lat) * Math.sin(cloud.lon + rotation * 1.2) * R;
      const py = cy + Math.sin(cloud.lat) * R;
      const cr = R * cloud.size;
      const cg = ctx.createRadialGradient(px, py, 0, px, py, cr);
      cg.addColorStop(0, `rgba(255,255,255,${cloud.opacity * fade})`);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(px, py, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // City lights (night side only)
    for (const city of cityLights) {
      const lonR = city.lon + rotation * 1.1;
      const px   = cx + Math.cos(city.lat) * Math.sin(lonR) * R;
      const py   = cy + Math.sin(city.lat) * R;
      if (Math.cos(city.lat) * Math.cos(lonR) < -0.1) {
        ctx.beginPath();
        ctx.arc(px, py, 1.8 * city.brightness, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,240,180,${0.55 * city.brightness * fade})`;
        ctx.fill();
      }
    }

    // Two-pass terminator (soft penumbra)
    const tGrad1 = ctx.createLinearGradient(cx + R * 0.28, cy, cx + R * 0.55, cy);
    tGrad1.addColorStop(0, 'rgba(0,0,0,0)');
    tGrad1.addColorStop(1, `rgba(0,0,12,${0.60 * fade})`);
    ctx.fillStyle = tGrad1;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    const tGrad2 = ctx.createRadialGradient(cx + R * 0.52, cy, R * 0.05, cx + R * 0.60, cy, R * 1.05);
    tGrad2.addColorStop(0,    `rgba(0,0,10,${0.78 * fade})`);
    tGrad2.addColorStop(0.55, `rgba(0,0,10,${0.35 * fade})`);
    tGrad2.addColorStop(1,    'rgba(0,0,0,0)');
    ctx.fillStyle = tGrad2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // --- Layer 4: ISS-like satellite on inclined orbit ---
    const satOrbitR = R * 1.28;
    const satAngle  = time * 0.55;
    const satTilt   = 0.35;
    const satX      = cx + Math.cos(satAngle) * satOrbitR;
    const satY      = cy + Math.sin(satAngle) * satOrbitR * satTilt;

    ctx.save();
    ctx.translate(satX, satY);
    ctx.rotate(satAngle);
    ctx.fillStyle = `rgba(200,210,225,${0.85 * fade})`;
    ctx.fillRect(-4, -1.5, 8, 3);
    ctx.fillStyle = `rgba(40,80,180,${0.75 * fade})`;
    ctx.fillRect(-10, -1, 5, 2);
    ctx.fillRect(  5, -1, 5, 2);
    ctx.restore();

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Earth Orbit', init, update, destroy };
}

/* ============================================================
   SCENE: CONSTELLATIONS
   Layer stack:
     1. Hue-shifting nebula wash background
     2. Background star field (280 stars)
     3. Occasional shooting star
     4. Five constellations: star dots + connection lines
   Time evolution:
     - Connection lines draw in over first ~19 seconds.
     - Nebula hue shifts from violet (270) to teal (200).
     - Cursor attracts nearby constellation stars (18px max).
     - Constellation names fade in after their lines complete.
   ============================================================ */

function SceneConstellations() {
  const CONSTELLATION_SHAPES = [
    { name:'Orion',      pts:[[0.20,0.24],[0.22,0.31],[0.25,0.38],[0.18,0.44],[0.28,0.44],[0.19,0.52],[0.30,0.52],[0.24,0.58]] },
    { name:'Ursa Major', pts:[[0.55,0.14],[0.60,0.18],[0.66,0.17],[0.72,0.15],[0.72,0.22],[0.66,0.28],[0.60,0.28]] },
    { name:'Cassiopeia', pts:[[0.12,0.64],[0.18,0.57],[0.24,0.64],[0.30,0.57],[0.36,0.64]] },
    { name:'Crux',       pts:[[0.72,0.54],[0.72,0.68],[0.64,0.61],[0.80,0.61]] },
    { name:'Scorpius',   pts:[[0.78,0.29],[0.83,0.34],[0.88,0.37],[0.85,0.43],[0.80,0.46],[0.78,0.52]] },
  ];

  let constellations = [];
  let bgStars        = [];
  let shootingStars  = [];

  function init(ctx, w, h) {
    constellations = CONSTELLATION_SHAPES.map(shape => ({
      name: shape.name,
      stars: shape.pts.map(([ux, uy]) => ({
        bx: ux * w + rand(-8, 8),
        by: uy * h + rand(-8, 8),
        x:  ux * w + rand(-8, 8),
        y:  uy * h + rand(-8, 8),
        radius:        rand(1.2, 2.8),
        opacity:       rand(0.55, 0.90),
        twinkleOffset: rand(0, Math.PI * 2),
        twinkleSpeed:  rand(0.3, 0.9),
      })),
    }));

    bgStars = [];
    for (let i = 0; i < 280; i++) {
      bgStars.push(new Star(rand(0,w), rand(0,h), rand(0.2,1.0), rand(0.02,0.08), rand(0.05,0.4)));
    }

    shootingStars = [];
  }

  function _spawnShootingStar(w, h) {
    return {
      x: rand(0, w), y: rand(0, h * 0.5),
      vx: rand(4, 9), vy: rand(1.5, 4),
      len: rand(40, 110),
      life: 0, maxLife: rand(0.3, 0.7),
    };
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade        = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;
    const lineProgress = clamp(progress * 3.2, 0, 1);
    const ox          = (mouse.x / w - 0.5) * 20;
    const oy          = (mouse.y / h - 0.5) * 14;

    // --- Layer 1: shifting nebula wash ---
    const nebHue = lerp(270, 200, progress);
    ctx.fillStyle = `hsla(${nebHue},60%,12%,${ending ? 0.08 : 0.18})`;
    ctx.fillRect(0, 0, w, h);

    const nebAlpha = (0.06 + Math.sin(progress * Math.PI) * 0.04) * fade;
    const ng = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    ng.addColorStop(0, `hsla(${nebHue},55%,18%,${nebAlpha})`);
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.fillRect(0, 0, w, h);

    // --- Layer 2: background stars ---
    for (const s of bgStars) {
      ctx.beginPath();
      ctx.arc(s.x + ox * 0.3, s.y + oy * 0.3, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(185,200,235,${s.currentOpacity(time) * fade})`;
      ctx.fill();
    }

    // --- Layer 3: shooting stars ---
    if (Math.random() < 0.003 && shootingStars.length < 2) {
      shootingStars.push(_spawnShootingStar(w, h));
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const ss = shootingStars[i];
      ss.x += ss.vx; ss.y += ss.vy; ss.life += 0.03;
      if (ss.life >= ss.maxLife) { shootingStars.splice(i, 1); continue; }
      const lf   = 1 - ss.life / ss.maxLife;
      const endX = ss.x - ss.vx * (ss.len / Math.max(ss.vx, 0.1));
      const endY = ss.y - ss.vy * (ss.len / Math.max(ss.vx, 0.1));
      const sg   = ctx.createLinearGradient(ss.x, ss.y, endX, endY);
      sg.addColorStop(0, `rgba(255,255,255,${lf * 0.9 * fade})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath();
      ctx.moveTo(ss.x, ss.y);
      ctx.lineTo(endX, endY);
      ctx.strokeStyle = sg;
      ctx.lineWidth   = 1.5 * lf;
      ctx.stroke();
    }

    // --- Layer 4: constellations ---
    for (const con of constellations) {
      const stars = con.stars;

      // Cursor attraction: stars drift toward mouse within 160px
      for (const s of stars) {
        const dx   = mouse.x - s.bx;
        const dy   = mouse.y - s.by;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          const pull    = clamp(1 - dist / 160, 0, 1) * 18;
          const targetX = s.bx + (dx / dist) * pull;
          const targetY = s.by + (dy / dist) * pull;
          s.x = lerp(s.x, targetX + ox, 0.04);
          s.y = lerp(s.y, targetY + oy, 0.04);
        }
      }

      // Connection lines with progressive draw-in
      for (let i = 0; i < stars.length - 1; i++) {
        const segProg = clamp((lineProgress * stars.length) - i, 0, 1);
        if (segProg <= 0) continue;
        const s1  = stars[i];
        const s2  = stars[i + 1];
        const ex  = lerp(s1.x, s2.x, segProg);
        const ey  = lerp(s1.y, s2.y, segProg);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = `rgba(170,195,255,${0.24 * segProg * fade})`;
        ctx.lineWidth   = 0.8;
        ctx.stroke();
      }

      // Star dots with bloom
      for (const s of stars) {
        const tw = Math.sin(time * s.twinkleSpeed + s.twinkleOffset);
        const op = (s.opacity + tw * 0.1) * fade;
        drawBloomCircle(ctx, s.x, s.y, s.radius * 5,
          'rgba(200,220,255,__A__)', 'rgba(180,200,255,__A__)', op * 0.28);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245,250,255,${op})`;
        ctx.fill();
      }

      // Constellation label fades in once all lines are drawn
      const segCount    = stars.length - 1;
      const labelProg   = clamp((lineProgress * stars.length) - segCount, 0, 1);
      if (labelProg > 0.05) {
        const lcx = stars.reduce((sum, s) => sum + s.x, 0) / stars.length;
        const lcy = stars.reduce((sum, s) => sum + s.y, 0) / stars.length;
        ctx.font      = '300 9px Raleway, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(180,200,240,${labelProg * 0.35 * fade})`;
        ctx.fillText(con.name.toUpperCase(), lcx, lcy - 18);
      }
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Constellations', init, update, destroy };
}

/* ============================================================
   SCENE: GALAXY CLUSTER
   Layer stack:
     1. Background star field (320 stars)
     2. Faint inter-galaxy lensing arcs
     3. Five spiral galaxies (tinted, independently rotating)
     4. Foreground rogue stars with bloom
   Time evolution:
     - Slow zoom: positions scale from 1.0 to 1.18 relative to
       canvas centre over 60 seconds (parallax zoom illusion).
     - Each galaxy has unique tint from a five-colour palette.
     - Rotational drift: each galaxy spins at its own rate.
   ============================================================ */

function SceneGalaxyCluster() {
  let galaxies   = [];
  let bgStars    = [];
  let rogueStars = [];

  const GALAXY_TINTS = [
    { r:200, g:215, b:255 },  // cool blue-white
    { r:255, g:230, b:180 },  // warm amber
    { r:220, g:180, b:255 },  // rose-violet
    { r:180, g:240, b:230 },  // teal
    { r:240, g:210, b:200 },  // peach
  ];

  function _makeGalaxy(x, y, radius, angle, tintIndex) {
    return {
      x, y, bx: x, by: y,
      radius,
      angle,
      rotSpeed: rand(0.0008, 0.003) * (Math.random() > 0.5 ? 1 : -1),
      tint:     GALAXY_TINTS[tintIndex % GALAXY_TINTS.length],
      driftVx:  rand(-0.02, 0.02),
      driftVy:  rand(-0.01, 0.01),
    };
  }

  function init(ctx, w, h) {
    bgStars = [];
    for (let i = 0; i < 320; i++) {
      bgStars.push(new Star(rand(0,w), rand(0,h), rand(0.2,1.1), rand(0.01,0.07), rand(0.05,0.40)));
    }

    const cx    = w * 0.5;
    const cy    = h * 0.5;
    const mDim  = Math.min(w, h);

    galaxies = [
      _makeGalaxy(cx * 0.50, cy * 0.70, mDim * 0.13, 0.40, 0),
      _makeGalaxy(cx * 1.30, cy * 0.50, mDim * 0.10, 1.10, 1),
      _makeGalaxy(cx * 1.00, cy * 1.20, mDim * 0.17, 2.30, 2),
      _makeGalaxy(cx * 1.60, cy * 1.30, mDim * 0.09, 0.80, 3),
      _makeGalaxy(cx * 0.30, cy * 1.44, mDim * 0.08, 3.10, 4),
    ];

    rogueStars = [];
    for (let i = 0; i < 40; i++) {
      rogueStars.push(new Star(rand(0,w), rand(0,h), rand(0.5,2.2), rand(0.01,0.06), rand(0.2,0.7)));
    }
  }

  function _drawGalaxy(ctx, gx, gy, gr, gAngle, tint, fade, time) {
    const arms = 2;
    const pts  = 280;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(gAngle);

    for (let i = 0; i < pts; i++) {
      const t = i / pts;
      for (let arm = 0; arm < arms; arm++) {
        const angle    = t * Math.PI * 5 + (arm / arms) * Math.PI * 2;
        const dist     = t * gr;
        const scatter  = rand(-0.32 * dist, 0.32 * dist);
        const px       = Math.cos(angle) * dist + scatter;
        const py       = Math.sin(angle) * dist * 0.48 + scatter * 0.48;
        const brite    = Math.pow(1 - t, 0.6);
        const twinkle  = 0.5 + 0.5 * Math.sin(time * 0.7 + t * 18 + arm);
        const alpha    = brite * twinkle * 0.62 * fade;

        // Tinted arm stars
        const rb = Math.round(lerp(220, tint.r, t));
        const gb = Math.round(lerp(225, tint.g, t));
        const bb = Math.round(lerp(255, tint.b, t));

        ctx.beginPath();
        ctx.arc(px, py, rand(0.3, 1.0) * brite, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rb},${gb},${bb},${alpha})`;
        ctx.fill();
      }
    }

    // Central bulge
    const bulge = ctx.createRadialGradient(0, 0, 0, 0, 0, gr * 0.25);
    bulge.addColorStop(0, `rgba(${Math.min(tint.r+55,255)},${Math.min(tint.g+50,255)},${Math.min(tint.b+20,255)},${0.75 * fade})`);
    bulge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bulge;
    ctx.beginPath();
    ctx.arc(0, 0, gr * 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function update(ctx, w, h, state) {
    const { time, progress, mouse, pulses, ending } = state;
    const fade = ending ? Math.max(0, 1 - (progress - 0.87) / 0.13) : 1;

    // Zoom grows from 1.0 → 1.18 over the 60 seconds
    const zoom = 1.0 + progress * 0.18;
    const ox   = (mouse.x / w - 0.5) * 12;
    const oy   = (mouse.y / h - 0.5) * 8;

    // --- Layer 1: background ---
    ctx.fillStyle = `rgba(0,0,0,${ending ? 0.09 : 0.22})`;
    ctx.fillRect(0, 0, w, h);

    for (const s of bgStars) {
      ctx.beginPath();
      ctx.arc(s.x + ox * 0.18, s.y + oy * 0.18, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(190,208,238,${s.currentOpacity(time) * fade})`;
      ctx.fill();
    }

    // --- Lensing arcs between galaxy pairs ---
    ctx.save();
    ctx.strokeStyle = `rgba(180,200,255,${0.04 * fade})`;
    ctx.lineWidth   = 1;
    for (let i = 0; i < 4; i++) {
      const ga = galaxies[i % galaxies.length];
      const gb = galaxies[(i + 1) % galaxies.length];
      const ax = lerp(ga.x, gb.x, 0.5);
      const ay = lerp(ga.y, gb.y, 0.5);
      ctx.beginPath();
      ctx.arc(ax + ox, ay + oy, rand(20, 55), 0, Math.PI * 0.7);
      ctx.stroke();
    }
    ctx.restore();

    // --- Layer 2: galaxies (zoom applied relative to canvas centre) ---
    for (const g of galaxies) {
      g.angle += g.rotSpeed;
      g.x = g.bx + Math.sin(time * 0.05 + g.angle) * 2.5 + g.driftVx * time * 0.6;
      g.y = g.by + Math.cos(time * 0.04 + g.angle) * 1.8 + g.driftVy * time * 0.6;

      const zx = w * 0.5 + (g.x - w * 0.5) * zoom + ox;
      const zy = h * 0.5 + (g.y - h * 0.5) * zoom + oy;

      _drawGalaxy(ctx, zx, zy, g.radius * zoom, g.angle, g.tint, fade, time);
    }

    // --- Layer 3: foreground rogue stars with bloom ---
    for (const s of rogueStars) {
      const op = s.currentOpacity(time) * fade;
      drawBloomCircle(ctx, s.x + ox * 0.5, s.y + oy * 0.5, s.radius * 3.5,
        'rgba(230,240,255,__A__)', 'rgba(200,215,255,__A__)', op * 0.3);
      ctx.beginPath();
      ctx.arc(s.x + ox * 0.5, s.y + oy * 0.5, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(240,248,255,${op})`;
      ctx.fill();
    }

    for (const pulse of pulses) pulse.draw(ctx);
  }

  function destroy() {}
  return { name: 'Galaxy Cluster', init, update, destroy };
}
