# Angry Birds 3D

A physics-based, Angry Birds–style slingshot game rendered in a **side-on 3D
landscape**. Drag the bird back, release, and knock the green pigs off their
towers — impacts blow the pigs apart into flying debris with smoke and dust.

**Stack:** [Three.js](https://threejs.org/) (3D rendering) +
[cannon-es](https://pmndrs.github.io/cannon-es/) (rigid-body physics), bundled
with [Vite](https://vitejs.dev/) into a static site that deploys to
**Vercel** with zero configuration.

## Play

| Action | Control |
| --- | --- |
| Aim & launch | **Left-click + drag** the bird back, then release |
| Power | The farther back you pull, the harder it flies (see the power meter) |
| Orbit camera | **Right-click + drag** (limited to keep the side view) |
| Restart level | **R** |
| Skip a settling bird | **Space** |

Clear every pig to advance. Unused birds convert into a bonus at the end of
each level.

## Develop

```bash
npm install
npm run dev        # local dev server with hot reload
npm run build      # production build -> dist/
npm run preview    # serve the production build locally
```

## Deploy (Vercel)

The repo is a standard Vite static site. Vercel auto-detects it, or uses the
committed `vercel.json`:

- **Build command:** `npm run build`
- **Output directory:** `dist`

No server, environment variables, or backend are required — it's fully static.

## Project layout

```
index.html        # HUD, overlay, styles, canvas host
src/main.js       # UI bindings + boot
src/game.js       # Three.js scene, cannon-es world, input, gameplay, FX
src/levels.js     # Level layouts (blocks + pigs)
vite.config.js    # Vite build config (base: './')
vercel.json       # Vercel static-deploy config
```

## A note on Defold

This game was originally scoped to use the **Defold** engine. Defold compiles a
project to an HTML5/WebAssembly bundle via its build tool (`bob.jar`), which
must download the engine runtime from `d.defold.com`. The isolated build
environment used to author this repo blocks that host, so a Defold web bundle
could not be produced or verified here.

To deliver a game that is **genuinely playable and deploys to Vercel with no
build friction**, it was implemented on a web-native 3D stack (Three.js +
cannon-es) that meets every functional goal: a 3D landscape, side-on view,
slingshot physics, destructible structures, and explosive debris effects. If an
authentic Defold pipeline is still desired, it can be added as a follow-up
(e.g. a Vercel build step that runs `bob.jar`), with the caveat that it depends
on network access to Defold's CDN at build time.
