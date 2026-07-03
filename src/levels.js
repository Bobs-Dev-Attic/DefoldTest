// Level layouts for Angry Birds 3D (side-on view).
// Everything sits in the launch plane (z ~ 0) so the bird, which flies along
// +X, can strike every target. The box DEPTH (d) still gives each piece a solid
// 3D look with real shadows. Ground is at y = 0; a block's position is its CENTER.
// block: { x, y, z, w, h, d }
// pig:   { x, y, z, r }

export const LEVELS = [
  {
    name: 'First Nest',
    birds: 3,
    blocks: [
      { x: 7.5, y: 1.0, z: 0, w: 1.0, h: 2.0, d: 1.6 }, // left post
      { x: 11.5, y: 1.0, z: 0, w: 1.0, h: 2.0, d: 1.6 }, // right post
      { x: 9.5, y: 2.35, z: 0, w: 5.0, h: 0.7, d: 1.6 }, // roof beam
    ],
    pigs: [
      { x: 9.5, y: 0.9, z: 0, r: 0.9 },
    ],
  },
  {
    name: 'Twin Tower',
    birds: 4,
    blocks: [
      // ground floor
      { x: 7.5, y: 1.0, z: 0, w: 1.0, h: 2.0, d: 1.6 },
      { x: 11.5, y: 1.0, z: 0, w: 1.0, h: 2.0, d: 1.6 },
      { x: 9.5, y: 2.3, z: 0, w: 5.0, h: 0.6, d: 1.6 }, // floor beam (top 2.6)
      // upper floor
      { x: 8.0, y: 3.6, z: 0, w: 0.9, h: 2.0, d: 1.4 },
      { x: 11.0, y: 3.6, z: 0, w: 0.9, h: 2.0, d: 1.4 },
      { x: 9.5, y: 4.9, z: 0, w: 4.2, h: 0.6, d: 1.4 }, // top beam
    ],
    pigs: [
      { x: 9.5, y: 0.9, z: 0, r: 0.85 },  // ground floor
      { x: 9.5, y: 3.45, z: 0, r: 0.85 }, // sits on floor beam (top 2.6)
    ],
  },
  {
    name: 'Fortress',
    birds: 5,
    blocks: [
      // three pillars
      { x: 6.0, y: 1.5, z: 0, w: 1.0, h: 3.0, d: 1.8 },
      { x: 9.0, y: 1.5, z: 0, w: 1.0, h: 3.0, d: 1.8 },
      { x: 12.0, y: 1.5, z: 0, w: 1.0, h: 3.0, d: 1.8 },
      // two roof spans resting on the pillars (bottom at 3.0, top at 3.7)
      { x: 7.5, y: 3.35, z: 0, w: 4.0, h: 0.7, d: 1.8 },
      { x: 10.5, y: 3.35, z: 0, w: 4.0, h: 0.7, d: 1.8 },
    ],
    pigs: [
      { x: 7.5, y: 0.85, z: 0, r: 0.85 },  // between pillars, left
      { x: 10.5, y: 0.85, z: 0, r: 0.85 }, // between pillars, right
      { x: 7.5, y: 4.5, z: 0, r: 0.8 },    // king pig on the left roof span (top 3.7)
    ],
  },
];
