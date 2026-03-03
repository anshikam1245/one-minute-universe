# One Minute Universe

A cinematic, browser-based web experience that grants the user exactly sixty seconds inside a self-contained cosmos. No databases. No frameworks. No replays.

---

## Overview

One Minute Universe is a contemplative interactive experience built entirely with vanilla HTML5, CSS3, and JavaScript. The user selects a cosmic perspective before entering — Moon, Sun, Milky Way, Solar System, Earth Orbit, Constellations, or Galaxy Cluster — and the chosen environment animates continuously for precisely sixty seconds before the universe closes.

The experience is designed to evoke the feeling of witnessing something that cannot be paused or rewound: a single uninterrupted moment in deep space.

---

## Concept

Modern interfaces optimize for persistence — sessions are saved, actions are undoable, and content is available on demand. One Minute Universe inverts this by making time the central constraint. The user knows, from the moment they enter, that the experience will end. This awareness changes how they attend to it.

The timer is intentionally non-numeric: a slowly emptying arc ring in the corner. As the sixty seconds near completion, the scene begins a visual collapse — animations slow, stars dim, the environment fades — culminating in a fade to black and a single closing message.

---

## Interaction Flow

1. **Opening screen** — A black void fades in with ambient particles drifting upward. After a brief pause, introductory text appears: *"You have one minute. Choose how you wish to witness it."*

2. **Universe selection** — Seven cards appear with staggered reveal animations. Each card shows an icon, a name, and a short atmospheric description of the view. The user selects one, which highlights the card and reveals the *Enter Experience* button.

3. **Fullscreen entry** — Clicking *Enter Experience* requests fullscreen via the browser Fullscreen API. If the request is granted, the selected universe launches inside a fullscreen context. A brief *"Press ESC to exit"* hint fades in and out at the top of the screen. If fullscreen is unavailable or the user declines the browser prompt, the experience starts in a normal windowed state.

4. **Universe experience** — The canvas fills with the selected animated environment. A circular progress ring appears in the top-right corner. Mouse movement applies subtle parallax effects to the scene. Clicking anywhere produces a star-pulse effect — an expanding ring with outward sparks. No numeric countdown is shown.

5. **Ending sequence** — In the final eight seconds, the scene begins collapsing: animations decelerate, brightness falls. At sixty seconds, fullscreen mode is exited automatically and the canvas fades to black over several frames.

6. **Closing screen** — *"Every moment passes. Thank you for being here."* An *Enter again* button allows the user to restart the full experience from the selection screen.

---

## Fullscreen Immersive Mode

One Minute Universe includes a dedicated fullscreen mode designed to remove browser chrome and peripheral distractions, presenting the experience as a standalone immersive artwork.

### Entry Flow

After selecting a universe view, the *Enter Experience* button appears. Clicking it triggers a fullscreen request on `document.documentElement`. The universe animation does not begin until fullscreen is successfully entered, ensuring the experience is always presented in the intended context.

### ESC Hint

Once inside fullscreen, a *"Press ESC to exit"* hint fades in briefly at the top of the screen and then fades out automatically. This follows the convention of immersive browser applications without permanently cluttering the view.

### Ending Integration

When the 60-second timer completes, `document.exitFullscreen()` (and its vendor-prefixed equivalents) is called before the ending message is shown. This means the closing screen appears in the normal browser window, returning the user to their standard environment after the experience concludes.

### Fallback Behaviour

If the Fullscreen API is not available (older browsers, certain embedded contexts, or secure iframe restrictions), the *Enter Experience* button starts the animation in windowed mode without any error or interruption to the user.

### Manual ESC During Experience

If the user presses ESC themselves mid-experience, fullscreen exits but the animation continues uninterrupted in the browser window. The 60-second timer is not reset. This prevents accidental early termination while respecting browser security requirements that allow users to always exit fullscreen.

---

## Universe Scenes

| Scene | Description |
|---|---|
| Moon | Slowly rotating cratered surface with atmospheric glow and drifting cloud wisps |
| Sun | Plasma convection cells, expanding solar flares, and radial corona rays |
| Milky Way | Three-depth-layer star field with mouse-driven parallax drift and galactic band |
| Solar System | Central star with seven orbiting planets including Saturn's ring and Earth's moon |
| Earth Orbit | Rotating globe with ocean, land masses, cloud layer, and terminator shadow |
| Constellations | Five constellation shapes whose connecting lines draw in progressively over time |
| Galaxy Cluster | Five spiral galaxies with arm structure, central bulge, and slow rotation |

---

## Technical Structure

```
one-minute-universe/
  index.html      Entry point. Three screen sections, meta tags, script imports.
  style.css       All visual styling. CSS custom properties, animation keyframes.
  universe.js     Shared utilities: canvas resize, math helpers, Star class,
                  ParticleSystem, StarPulse, and the opening particle field.
  scenes.js       Seven scene constructors. Each exports { name, init, update, destroy }.
  script.js       Application controller. State machine, render loop, event handling.
  README.md       This file.
  LICENSE         MIT License.
```

### Module Responsibilities

**universe.js** is loaded first and exposes all shared primitives as globals: `resizeCanvas`, `lerp`, `clamp`, `mapRange`, `rand`, `randInt`, easing functions, `Star`, `ParticleSystem`, `StarPulse`, and `OpeningParticles`.

**scenes.js** depends on universe.js globals and registers all scene constructors in the `SCENES` object. Each scene follows a consistent interface:
- `init(ctx, w, h)` — called once on scene start; builds initial state
- `update(ctx, w, h, state)` — called every animation frame; receives `{ time, progress, mouse, pulses, ending }`
- `destroy()` — called when scene exits; releases resources

**script.js** is the orchestrator. It manages the state machine (`opening` → `universe` → `ending`), drives the render loop via `requestAnimationFrame`, updates the SVG timer ring, handles all DOM events, and calls into the active scene's `update` method each frame. It also contains the `Fullscreen` module, a self-contained IIFE that wraps the Fullscreen API with vendor-prefix fallbacks.

### Fullscreen API

The `Fullscreen` module in `script.js` abstracts the following vendor-prefixed methods into a consistent interface:

| Method | Purpose |
|---|---|
| `Fullscreen.isSupported()` | Returns true if any fullscreen API variant is available |
| `Fullscreen.isActive()` | Returns true if the document is currently in fullscreen |
| `Fullscreen.enter()` | Requests fullscreen; returns a Promise |
| `Fullscreen.exit()` | Exits fullscreen if active; returns a Promise |
| `Fullscreen.onChange(fn)` | Registers a handler for all fullscreen change events |

Vendor prefixes covered: standard (`fullscreen`), WebKit (`webkitFullscreen`), Mozilla (`mozFullScreen`), and Microsoft (`msFullscreen`).

### Animation Architecture

The universe canvas uses a persistent, non-clearing approach: each frame paints a semi-transparent black rectangle over the previous frame rather than clearing it entirely. This produces a natural motion-trail effect that reinforces the sense of depth and continuous motion. The opacity of this overlay determines how quickly trails decay — tuned per scene.

The ending collapse is implemented as a separate animation phase. When `progress` crosses 0.87 (approximately 52 seconds), the scene receives `ending: true` in its state and begins reducing its output opacity. At `progress >= 1`, the render loop stops and a fade-to-black overlay is applied across additional frames.

### Timer Ring

The progress ring is an SVG circle with `stroke-dasharray` set to its circumference (approximately 213.63px for r=34). The `stroke-dashoffset` advances from 0 to the full circumference as time passes, causing the ring to empty clockwise. The stroke color interpolates from a cool blue-white toward a warm amber as time runs out.

---

## Setup Instructions

No build tools, no package manager, no server configuration required.

**Option A: Open directly**

Open `index.html` in any modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+).

**Option B: Local development server**

If your browser blocks local file system canvas operations (some do), serve the files from a local HTTP server:

```bash
# Python 3
python3 -m http.server 8080

# Node.js (npx)
npx serve .
```

Then open `http://localhost:8080` in your browser.

**Option C: Static deployment**

The project is deployment-ready for any static hosting platform:

- **Netlify**: Drag the project folder onto the Netlify deploy area.
- **Vercel**: `vercel --prod` from the project directory.
- **GitHub Pages**: Push to a repository and enable GitHub Pages on the root of the main branch.

No build step is required. All files are static assets.

---

## Browser Compatibility

| Feature | Requirement |
|---|---|
| Canvas 2D API | All modern browsers |
| CSS custom properties | Chrome 49+, Firefox 31+, Safari 9.1+ |
| `requestAnimationFrame` | Universal modern browser support |
| SVG stroke-dashoffset animation | Universal modern browser support |
| CSS Grid | Chrome 57+, Firefox 52+, Safari 10.1+ |

---

## Performance Notes

- Device pixel ratio scaling is applied to the canvas for crisp rendering on high-DPI displays.
- The Galaxy Cluster scene is the most computationally intensive; it draws approximately 300 points per galaxy arm per frame. On lower-end hardware, frame rates may drop below 60fps in this scene.
- All scenes degrade gracefully at lower frame rates; the 60-second wall-clock timer is driven by `performance.now()` rather than frame count, so the experience always ends at exactly 60 seconds regardless of frame rate.

---

## Future Improvements

- **Audio layer** — Ambient generative audio per scene using the Web Audio API.
- **Accessibility** — Keyboard navigation for scene selection; reduced-motion mode.
- **Mobile optimization** — Scene-specific touch gesture support (pinch, drag).
- **WebGL port** — Moving the Galaxy Cluster and Solar System scenes to WebGL for higher particle counts at better performance.
- **Scene transition animation** — A brief warp/portal effect when moving from the selection screen into the chosen universe.
- **Screenshot capture** — Allow users to save a still from their 60 seconds.
- **More scenes** — Neutron star, black hole accretion disk, aurora borealis from orbit.

---

## Author

**Anshika Mittal**

---

## License

MIT. See LICENSE for full terms.
