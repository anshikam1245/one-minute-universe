/**
 * universe.js
 * ============================================================
 * Core utilities for the One Minute Universe experience.
 *
 * Responsibilities:
 *  - Canvas resize management
 *  - Shared math / easing helpers
 *  - Particle system base class (used by multiple scenes)
 *  - Star-pulse effect (click interaction)
 *  - Opening-screen ambient particle field
 * ============================================================
 */

'use strict';

/* ----------------------------------------------------------
   CANVAS UTILITY
   Keep a canvas pixel-perfect on any screen density.
   ---------------------------------------------------------- */

/**
 * Resizes a canvas to fill its parent, accounting for
 * device pixel ratio so it is crisp on Retina screens.
 *
 * @param {HTMLCanvasElement} canvas
 * @returns {{ width: number, height: number }} logical (CSS) dimensions
 */
function resizeCanvas(canvas) {
  const dpr    = window.devicePixelRatio || 1;
  const width  = canvas.clientWidth  || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;

  canvas.width  = width  * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  return { width, height };
}

/* ----------------------------------------------------------
   MATH HELPERS
   ---------------------------------------------------------- */

/** Linear interpolation from a to b by t (0..1). */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Clamp value between min and max. */
function clamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

/** Map a value from one range to another. */
function mapRange(val, inMin, inMax, outMin, outMax) {
  return outMin + ((val - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/** Returns a random float between min (inclusive) and max (exclusive). */
function rand(min, max) {
  return min + Math.random() * (max - min);
}

/** Returns a random integer between min and max (both inclusive). */
function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

/* ----------------------------------------------------------
   EASING FUNCTIONS
   ---------------------------------------------------------- */

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function easeInQuad(t) {
  return t * t;
}

/* ----------------------------------------------------------
   STAR CLASS
   Lightweight point star used across multiple scenes.
   ---------------------------------------------------------- */

class Star {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} radius  - visual size
   * @param {number} speed   - drift speed multiplier
   * @param {number} opacity - base opacity
   */
  constructor(x, y, radius, speed, opacity) {
    this.x       = x;
    this.y       = y;
    this.radius  = radius;
    this.speed   = speed;
    this.opacity = opacity;

    // Twinkle phase offset so stars don't pulse in sync
    this.twinkleOffset = rand(0, Math.PI * 2);
    this.twinkleSpeed  = rand(0.3, 1.1);
  }

  /** Return current opacity with subtle twinkle. */
  currentOpacity(time) {
    const twinkle = Math.sin(time * this.twinkleSpeed + this.twinkleOffset);
    return clamp(this.opacity + twinkle * 0.12, 0.02, 1.0);
  }
}

/* ----------------------------------------------------------
   PARTICLE SYSTEM
   Generic base used by the opening screen and some scenes.
   ---------------------------------------------------------- */

class ParticleSystem {
  /**
   * @param {number} count   - number of particles
   * @param {number} width   - canvas logical width
   * @param {number} height  - canvas logical height
   */
  constructor(count, width, height) {
    this.width    = width;
    this.height   = height;
    this.particles = [];

    for (let i = 0; i < count; i++) {
      this.particles.push(this._create());
    }
  }

  /** Create a single random particle. */
  _create() {
    return {
      x:       rand(0, this.width),
      y:       rand(0, this.height),
      vx:      rand(-0.08, 0.08),  // very slow horizontal drift
      vy:      rand(-0.05, -0.18), // slow upward drift
      size:    rand(0.5, 1.8),
      opacity: rand(0.1, 0.55),
      life:    rand(0, 1),         // 0..1 lifecycle position
      maxLife: rand(0.4, 1.0),
    };
  }

  /**
   * Advance all particles by one frame.
   * Particles that expire are replaced.
   */
  update() {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x   += p.vx;
      p.y   += p.vy;
      p.life += 0.002;

      if (p.life >= p.maxLife || p.y < -5) {
        // Recycle: respawn at bottom
        this.particles[i] = this._create();
        this.particles[i].y = this.height + 5;
      }
    }
  }

  /**
   * Draw all particles.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} globalAlpha - master fade (0..1)
   */
  draw(ctx, globalAlpha = 1) {
    for (const p of this.particles) {
      // Fade in/out over lifetime
      const lifeFade = Math.sin((p.life / p.maxLife) * Math.PI);
      const alpha    = p.opacity * lifeFade * globalAlpha;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200, 210, 235, ${alpha})`;
      ctx.fill();
    }
  }

  /** Update canvas dimensions on resize. */
  resize(width, height) {
    this.width  = width;
    this.height = height;
  }
}

/* ----------------------------------------------------------
   STAR PULSE EFFECT
   Triggered on click during the universe experience.
   ---------------------------------------------------------- */

class StarPulse {
  /**
   * @param {number} x - click x
   * @param {number} y - click y
   */
  constructor(x, y) {
    this.x        = x;
    this.y        = y;
    this.progress = 0;   // 0..1
    this.done     = false;

    // How many secondary sparks to emit
    this.sparks = [];
    const count = randInt(5, 9);
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const dist  = rand(18, 55);
      this.sparks.push({
        tx: x + Math.cos(angle) * dist,
        ty: y + Math.sin(angle) * dist,
        size: rand(0.6, 1.6),
      });
    }
  }

  /** Advance animation. Call every frame. */
  update() {
    this.progress += 0.028;
    if (this.progress >= 1) this.done = true;
  }

  /**
   * Draw the pulse ring and sparks.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const t     = easeOutQuart(this.progress);
    const alpha = 1 - t;

    // Expanding ring
    const radius = t * 40;
    ctx.beginPath();
    ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(200, 210, 245, ${alpha * 0.7})`;
    ctx.lineWidth   = 1;
    ctx.stroke();

    // Central bright dot
    ctx.beginPath();
    ctx.arc(this.x, this.y, 2.5 * (1 - t), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240, 245, 255, ${alpha})`;
    ctx.fill();

    // Sparks that travel outward
    for (const spark of this.sparks) {
      const sx = lerp(this.x, spark.tx, t);
      const sy = lerp(this.y, spark.ty, t);

      ctx.beginPath();
      ctx.arc(sx, sy, spark.size * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(210, 220, 255, ${alpha * 0.8})`;
      ctx.fill();
    }
  }
}

/* ----------------------------------------------------------
   OPENING SCREEN PARTICLE FIELD
   Subtle ambient particles that appear before the main UI.
   ---------------------------------------------------------- */

const OpeningParticles = (function () {
  let canvas, ctx, system, dims, animId, time = 0;

  function init() {
    canvas = document.getElementById('canvas-opening');
    ctx    = canvas.getContext('2d');
    dims   = resizeCanvas(canvas);
    system = new ParticleSystem(90, dims.width, dims.height);

    window.addEventListener('resize', () => {
      dims = resizeCanvas(canvas);
      system.resize(dims.width, dims.height);
    });

    loop();
  }

  function loop() {
    animId = requestAnimationFrame(loop);
    time  += 0.016;

    ctx.clearRect(0, 0, dims.width, dims.height);

    // Deep void background gradient
    const bg = ctx.createRadialGradient(
      dims.width * 0.5, dims.height * 0.5, dims.height * 0.1,
      dims.width * 0.5, dims.height * 0.5, dims.height * 0.85
    );
    bg.addColorStop(0, '#06090f');
    bg.addColorStop(1, '#000000');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, dims.width, dims.height);

    system.update();
    system.draw(ctx, 1);
  }

  function stop() {
    cancelAnimationFrame(animId);
  }

  return { init, stop };
})();

/* ----------------------------------------------------------
   BLOOM CIRCLE UTILITY
   Shared radial glow renderer used by all scenes.
   colorInner and colorOuter must contain the placeholder
   string __A__ which is substituted with the alpha value.

   Example:
     drawBloomCircle(ctx, x, y, 40,
       'rgba(255,200,80,__A__)', 'rgba(255,100,0,__A__)', 0.4);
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

/* ----------------------------------------------------------
   EXPORTS (accessed as globals via script tags)
   ---------------------------------------------------------- */

// These are used by scenes.js and script.js:
// resizeCanvas, lerp, clamp, mapRange, rand, randInt,
// easeInOutCubic, easeOutQuart, easeInQuad,
// Star, ParticleSystem, StarPulse, OpeningParticles,
// drawBloomCircle
