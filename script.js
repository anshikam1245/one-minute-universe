/**
 * script.js
 * ============================================================
 * Main application controller for One Minute Universe.
 *
 * Manages:
 *  - Application state machine (opening → universe → ending)
 *  - Screen transitions
 *  - 60-second timer and timer ring SVG
 *  - Universe canvas animation loop
 *  - Mouse/click interaction tracking
 *  - Ending sequence collapse animation
 * ============================================================
 */

'use strict';

/* ----------------------------------------------------------
   APPLICATION STATE
   ---------------------------------------------------------- */

const App = {
  state:          'opening',    // 'opening' | 'universe' | 'ending'
  selectedScene:  null,         // scene key string, e.g. 'moon'
  sceneInstance:  null,         // active scene object {init, update, destroy}

  // Timer
  startTime:      null,         // performance.now() when universe began
  DURATION_MS:    60000,        // 60 seconds in milliseconds
  progress:       0,            // 0..1

  // Rendering
  canvas:         null,
  ctx:            null,
  canvasDims:     { width: 0, height: 0 },
  animFrameId:    null,
  time:           0,            // scene time in seconds

  // Interaction
  mouse:          { x: 0, y: 0 },
  pulses:         [],           // active StarPulse instances

  // Collapse animation
  ending:         false,
  endingStarted:  false,
};

/* ----------------------------------------------------------
   DOM REFERENCES
   ---------------------------------------------------------- */

const DOM = {
  screenOpening:  document.getElementById('screen-opening'),
  screenUniverse: document.getElementById('screen-universe'),
  screenEnding:   document.getElementById('screen-ending'),

  canvasUniverse: document.getElementById('canvas-universe'),
  timerContainer: document.getElementById('timer-ring-container'),
  ringProgress:   document.getElementById('ring-progress'),
  universeLabel:  document.getElementById('universe-label'),
  interactHint:   document.getElementById('interaction-hint'),

  universeCards:       document.querySelectorAll('.universe-card'),
  universeSel:         document.getElementById('universe-selector'),
  enterExpContainer:   document.getElementById('enter-experience-container'),
  btnEnterExperience:  document.getElementById('btn-enter-experience'),
  escHint:             document.getElementById('esc-hint'),
  btnRestart:          document.getElementById('btn-restart'),
};

/* ----------------------------------------------------------
   FULLSCREEN MANAGER
   Wraps the Fullscreen API with vendor-prefix fallbacks and
   a simple supported/active state query.
   ---------------------------------------------------------- */

const Fullscreen = (function () {

  /** Returns true if the Fullscreen API is available in this browser. */
  function isSupported() {
    return !!(
      document.fullscreenEnabled       ||
      document.webkitFullscreenEnabled ||
      document.mozFullScreenEnabled    ||
      document.msFullscreenEnabled
    );
  }

  /** Returns true if the document is currently in fullscreen mode. */
  function isActive() {
    return !!(
      document.fullscreenElement       ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement    ||
      document.msFullscreenElement
    );
  }

  /**
   * Request fullscreen on the document element.
   * @returns {Promise} resolves when fullscreen is entered, rejects on failure
   */
  function enter() {
    const el = document.documentElement;
    if (el.requestFullscreen)              return el.requestFullscreen();
    if (el.webkitRequestFullscreen)        return el.webkitRequestFullscreen();
    if (el.mozRequestFullScreen)           return el.mozRequestFullScreen();
    if (el.msRequestFullscreen)            return el.msRequestFullscreen();
    return Promise.reject(new Error('Fullscreen API not supported'));
  }

  /**
   * Exit fullscreen if currently active.
   * @returns {Promise}
   */
  function exit() {
    if (!isActive()) return Promise.resolve();
    if (document.exitFullscreen)           return document.exitFullscreen();
    if (document.webkitExitFullscreen)     return document.webkitExitFullscreen();
    if (document.mozCancelFullScreen)      return document.mozCancelFullScreen();
    if (document.msExitFullscreen)         return document.msExitFullscreen();
    return Promise.resolve();
  }

  /**
   * Register a callback for fullscreen change events (enter and exit).
   * @param {Function} handler
   */
  function onChange(handler) {
    document.addEventListener('fullscreenchange',       handler);
    document.addEventListener('webkitfullscreenchange', handler);
    document.addEventListener('mozfullscreenchange',    handler);
    document.addEventListener('MSFullscreenChange',     handler);
  }

  return { isSupported, isActive, enter, exit, onChange };
})();

/* ----------------------------------------------------------
   TIMER RING
   SVG circle stroke-dashoffset drives the countdown arc.
   Circumference of r=34: 2 * PI * 34 ≈ 213.63
   ---------------------------------------------------------- */

const RING_CIRCUMFERENCE = 2 * Math.PI * 34;  // ~213.63

/**
 * Update the SVG timer ring.
 * @param {number} progress - 0 (full) to 1 (empty)
 */
function updateTimerRing(progress) {
  // As progress goes 0→1, dashoffset goes 0→circumference (ring empties)
  const offset = progress * RING_CIRCUMFERENCE;
  DOM.ringProgress.style.strokeDashoffset = offset;

  // Color shifts from cold blue → dim gold as time runs out
  const r = Math.round(lerp(200, 168, progress));
  const g = Math.round(lerp(204, 144, progress));
  const b = Math.round(lerp(221, 96,  progress));
  DOM.ringProgress.style.stroke = `rgba(${r},${g},${b},0.55)`;
}

/* ----------------------------------------------------------
   SCREEN TRANSITIONS
   ---------------------------------------------------------- */

/**
 * Show a screen by making it active; hide others.
 * @param {HTMLElement} screenEl - the screen to show
 */
function showScreen(screenEl) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
  });
  screenEl.classList.add('active');
}

/* ----------------------------------------------------------
   OPENING SCREEN SETUP
   ---------------------------------------------------------- */

function initOpening() {
  // Start ambient particle background
  OpeningParticles.init();

  // After introductory text animation (~4s), reveal selection cards
  setTimeout(() => {
    DOM.universeSel.classList.remove('hidden');
    // requestAnimationFrame ensures class change triggers transition
    requestAnimationFrame(() => {
      DOM.universeSel.classList.add('visible');
    });
  }, 4200);
}

/**
 * Internal launch function. Called either after fullscreen is entered
 * or directly as a fallback when fullscreen is unavailable.
 * Uses App.selectedScene which was set by the card click handler.
 */
function _launchUniverse() {
  startUniverse(App.selectedScene);
}

/* ----------------------------------------------------------
   STARTING THE UNIVERSE EXPERIENCE
   ---------------------------------------------------------- */

/**
 * Core universe initialisation. Separated from _launchUniverse
 * so the fullscreen flow can call it at the right moment.
 * @param {string} universeKey - e.g. 'moon'
 */
function startUniverse(universeKey) {
  App.selectedScene = universeKey;

  // Stop opening particles to free resources
  OpeningParticles.stop();

  // Transition screens
  showScreen(DOM.screenUniverse);

  // Setup canvas
  App.canvas    = DOM.canvasUniverse;
  App.ctx       = App.canvas.getContext('2d');
  App.canvasDims = resizeCanvas(App.canvas);

  // Fill initial frame with black to prevent flash
  App.ctx.fillStyle = '#000';
  App.ctx.fillRect(0, 0, App.canvasDims.width, App.canvasDims.height);

  // Instantiate scene
  const SceneConstructor = SCENES[universeKey];
  App.sceneInstance = SceneConstructor();
  App.sceneInstance.init(App.ctx, App.canvasDims.width, App.canvasDims.height);

  // Show universe label
  DOM.universeLabel.textContent = App.sceneInstance.name.toUpperCase();
  setTimeout(() => DOM.universeLabel.classList.add('visible'), 800);

  // Show timer
  setTimeout(() => DOM.timerContainer.classList.add('visible'), 600);

  // Reset state
  App.time          = 0;
  App.progress      = 0;
  App.pulses        = [];
  App.ending        = false;
  App.endingStarted = false;
  App.startTime     = performance.now();
  App.state         = 'universe';

  // Begin render loop
  renderLoop();
}

/* ----------------------------------------------------------
   MAIN RENDER LOOP
   ---------------------------------------------------------- */

function renderLoop() {
  if (App.state !== 'universe') return;

  App.animFrameId = requestAnimationFrame(renderLoop);

  const elapsed   = performance.now() - App.startTime;
  App.time       += 0.016;                              // approx seconds per frame
  App.progress    = clamp(elapsed / App.DURATION_MS, 0, 1);

  const w = App.canvasDims.width;
  const h = App.canvasDims.height;

  // Clear with near-black to produce motion trail effect
  App.ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  App.ctx.fillRect(0, 0, w, h);

  // Determine if we're in ending phase (last ~8 seconds)
  App.ending = App.progress >= 0.87;

  // Update and draw scene
  App.sceneInstance.update(App.ctx, w, h, {
    time:     App.time,
    progress: App.progress,
    mouse:    App.mouse,
    pulses:   App.pulses,
    ending:   App.ending,
  });

  // Advance and cull finished pulses
  for (let i = App.pulses.length - 1; i >= 0; i--) {
    App.pulses[i].update();
    if (App.pulses[i].done) App.pulses.splice(i, 1);
  }

  // Update timer ring
  updateTimerRing(App.progress);

  // Trigger ending sequence once
  if (App.progress >= 1 && !App.endingStarted) {
    App.endingStarted = true;
    beginEndingSequence();
  }
}

/* ----------------------------------------------------------
   ENDING SEQUENCE
   ---------------------------------------------------------- */

function beginEndingSequence() {
  App.state = 'ending';
  cancelAnimationFrame(App.animFrameId);

  // Fade out UI elements
  DOM.timerContainer.classList.remove('visible');
  DOM.universeLabel.classList.remove('visible');
  DOM.escHint.classList.add('hidden');

  // Exit fullscreen gracefully before presenting the ending screen.
  // The collapse animation runs during the exit transition.
  Fullscreen.exit().catch(() => {
    // Non-fatal if exit fails; proceed with collapse regardless.
  });

  // Collapse animation: render additional frames fading to black
  let collapseAlpha = 0;

  function collapseFrame() {
    collapseAlpha = clamp(collapseAlpha + 0.012, 0, 1);
    const w = App.canvasDims.width;
    const h = App.canvasDims.height;

    App.ctx.fillStyle = `rgba(0, 0, 0, ${collapseAlpha * 0.07})`;
    App.ctx.fillRect(0, 0, w, h);

    if (collapseAlpha < 1) {
      requestAnimationFrame(collapseFrame);
    } else {
      // Fully blacked out — show ending screen
      showScreen(DOM.screenEnding);

      // Cleanup scene
      if (App.sceneInstance && App.sceneInstance.destroy) {
        App.sceneInstance.destroy();
      }
      App.sceneInstance = null;
    }
  }

  // Short delay before collapse starts (let scene finish naturally)
  setTimeout(() => {
    collapseFrame();
  }, 600);
}

/* ----------------------------------------------------------
   RESTART
   ---------------------------------------------------------- */

function restart() {
  // Reset App state
  App.state         = 'opening';
  App.selectedScene = null;
  App.progress      = 0;
  App.time          = 0;
  App.ending        = false;
  App.endingStarted = false;
  App.pulses        = [];

  // Reset timer ring
  updateTimerRing(0);
  DOM.timerContainer.classList.remove('visible');
  DOM.universeLabel.classList.remove('visible');
  DOM.escHint.classList.add('hidden');

  // Reset selector and Enter Experience button
  DOM.universeSel.classList.remove('visible');
  DOM.universeSel.classList.add('hidden');
  DOM.enterExpContainer.classList.remove('visible');
  DOM.enterExpContainer.classList.add('hidden');
  DOM.universeCards.forEach(c => c.classList.remove('selected'));

  // Ensure fullscreen is exited on manual restart
  Fullscreen.exit().catch(() => {});

  // Show opening screen
  showScreen(DOM.screenOpening);

  // Re-initialize opening after brief pause
  setTimeout(initOpening, 400);
}

/* ----------------------------------------------------------
   EVENT LISTENERS
   ---------------------------------------------------------- */

// Universe card selection — marks the chosen scene and reveals the Enter button
DOM.universeCards.forEach(card => {
  card.addEventListener('click', () => {
    const key = card.dataset.universe;
    if (!key || !SCENES[key]) return;

    // Track the pending selection
    App.selectedScene = key;

    // Visually indicate selected card
    DOM.universeCards.forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');

    // Reveal the Enter Experience button
    DOM.enterExpContainer.classList.remove('hidden');
    requestAnimationFrame(() => {
      DOM.enterExpContainer.classList.add('visible');
    });
  });
});

// Enter Experience button — requests fullscreen then launches the universe
DOM.btnEnterExperience.addEventListener('click', () => {
  if (!App.selectedScene) return;

  if (Fullscreen.isSupported()) {
    Fullscreen.enter()
      .then(() => {
        // Fullscreen granted — universe starts via the onChange handler below
      })
      .catch(() => {
        // User denied or browser blocked fullscreen — start normally
        _launchUniverse();
      });
  } else {
    // Fullscreen not available in this browser — start normally
    _launchUniverse();
  }
});

// Listen for fullscreen change to synchronise launch and ESC hint
Fullscreen.onChange(() => {
  if (Fullscreen.isActive()) {
    // Just entered fullscreen — show ESC hint and launch
    DOM.escHint.classList.remove('hidden');
    if (App.state === 'opening') {
      _launchUniverse();
    }
  } else {
    // Exited fullscreen (user pressed ESC or we called exit())
    DOM.escHint.classList.add('hidden');

    // If the experience is still running when the user manually presses ESC,
    // allow it to continue in windowed mode rather than forcing an end.
  }
});

// Restart button
DOM.btnRestart.addEventListener('click', restart);

// Mouse tracking for parallax / interaction
document.addEventListener('mousemove', (e) => {
  App.mouse.x = e.clientX;
  App.mouse.y = e.clientY;
});

// Click creates star pulses during universe experience
DOM.canvasUniverse.addEventListener('click', (e) => {
  if (App.state === 'universe') {
    App.pulses.push(new StarPulse(e.clientX, e.clientY));
  }
});

// Responsive canvas resize
window.addEventListener('resize', () => {
  if (App.canvas && App.state === 'universe') {
    App.canvasDims = resizeCanvas(App.canvas);

    // Reinitialize scene with new dimensions
    if (App.sceneInstance) {
      App.sceneInstance.init(App.ctx, App.canvasDims.width, App.canvasDims.height);
    }
  }
});

// Touch support: map touch to mouse for mobile
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    App.mouse.x = e.touches[0].clientX;
    App.mouse.y = e.touches[0].clientY;
  }
}, { passive: true });

DOM.canvasUniverse.addEventListener('touchstart', (e) => {
  if (App.state === 'universe' && e.touches.length > 0) {
    App.pulses.push(new StarPulse(e.touches[0].clientX, e.touches[0].clientY));
  }
}, { passive: true });

/* ----------------------------------------------------------
   BOOTSTRAP
   Run when DOM is ready.
   ---------------------------------------------------------- */

(function bootstrap() {
  // Center mouse to prevent initial parallax jump
  App.mouse = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };

  // Initialize opening screen
  initOpening();
})();
