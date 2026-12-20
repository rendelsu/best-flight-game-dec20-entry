// The archipelago: six volcanic islands on a salt sea, each with a coral strip,
// a village of lit windows, and a heightfield the flight model and renderer share.
// Coordinates are metres: x east, z north, altitude above the sea.

export const ISLANDS = [
  { name: 'Brinehaven', x: 0, z: 0, r: 1500, h: 190, volcano: 0.35, stripHdg: 0.35, village: 26, light: true },
  { name: 'Kelpwick', x: 3400, z: 2600, r: 1150, h: 150, volcano: 0.2, stripHdg: 2.25, village: 18, light: false },
  { name: 'Ashfall', x: -2600, z: 4300, r: 1700, h: 620, volcano: 1.0, stripHdg: 1.15, village: 12, light: false },
  { name: 'Gullspire', x: 1500, z: 6400, r: 950, h: 430, volcano: 0.75, stripHdg: 2.9, village: 10, light: true },
  { name: 'Far Lantern', x: 6200, z: 7200, r: 1050, h: 240, volcano: 0.45, stripHdg: 0.9, village: 8, light: true },
  { name: 'Tern Rock', x: -4200, z: -1800, r: 800, h: 300, volcano: 0.6, stripHdg: 1.9, village: 0, light: true },
];

function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// Smooth island profile with a volcanic cone and a flattened apron where the strip sits.
export function terrainHeight(x, z) {
  let best = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > isl.r * 1.35) continue;
    const t = Math.max(0, 1 - d / isl.r);
    let h = isl.h * Math.pow(t, 1.7);
    if (isl.volcano > 0) {
      const cone = Math.max(0, 1 - d / (isl.r * 0.42));
      h += isl.h * isl.volcano * 0.85 * Math.pow(cone, 1.35);
      if (d < isl.r * 0.10) h -= isl.h * isl.volcano * 0.30 * (1 - d / (isl.r * 0.10)); // crater bowl
    }
    h += (hash2(Math.floor(x / 140), Math.floor(z / 140)) - 0.5) * 14 * t; // rocky detail
    // Flatten the strip apron so landings are judged on the pilot, not the bumps.
    const s = stripOf(isl);
    const along = (x - s.x) * Math.sin(s.hdg) + (z - s.z) * Math.cos(s.hdg);
    const across = (x - s.x) * Math.cos(s.hdg) - (z - s.z) * Math.sin(s.hdg);
    const apron = Math.max(Math.abs(along) / (s.len * 0.62), Math.abs(across) / 150);
    if (apron < 1) h = h * apron * apron + s.alt * (1 - apron * apron);
    if (h > best) best = h;
  }
  return best;
}

const stripCache = new Map();
export function stripOf(island) {
  if (stripCache.has(island.name)) return stripCache.get(island.name);
  // Strips sit on the gentler flank, offset from the summit toward the sea breeze.
  const ox = Math.sin(island.stripHdg + 1.9) * island.r * 0.52;
  const oz = Math.cos(island.stripHdg + 1.9) * island.r * 0.52;
  const strip = {
    island: island.name,
    x: island.x + ox, z: island.z + oz,
    hdg: island.stripHdg, len: 640, width: 34, alt: 0,
  };
  stripCache.set(island.name, strip);
  // Sample the natural height once (without the apron flattening fighting itself):
  // walk outward until the flank is low, then pin the strip altitude there.
  strip.alt = Math.max(6, island.h * 0.16);
  return strip;
}

export function islandByName(name) {
  return ISLANDS.find((i) => i.name === name) || ISLANDS[0];
}

// Lay a ring course between two strips: a gentle S-curve with altitude breathing,
// so the pilot must turn, climb and descend rather than hold one heading.
export function layRingCourse(fromStrip, toStrip, count, baseAlt, seed) {
  const rings = [];
  const dx = toStrip.x - fromStrip.x, dz = toStrip.z - fromStrip.z;
  const dist = Math.hypot(dx, dz) || 1;
  const px = -dz / dist, pz = dx / dist; // perpendicular
  let s = seed * 7919 + 13;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    const sway = Math.sin(t * Math.PI * (1.6 + rand() * 0.9) + rand()) * Math.min(900, dist * 0.16) * (i % 2 ? 1 : -1) * 0.7;
    const x = fromStrip.x + dx * t + px * sway;
    const z = fromStrip.z + dz * t + pz * sway;
    const alt = Math.max(terrainHeight(x, z) + 70, baseAlt + Math.sin(t * Math.PI * 2.2) * 55 + (rand() - 0.5) * 40);
    rings.push({ x, z, alt, r: 46, hit: false, index: i });
  }
  // Face each ring along the course so threading it reads from the cockpit.
  for (let i = 0; i < rings.length; i++) {
    const prev = i === 0 ? fromStrip : rings[i - 1];
    const next = i === rings.length - 1 ? toStrip : rings[i + 1];
    rings[i].hdg = Math.atan2(next.x - prev.x, next.z - prev.z);
  }
  return rings;
}

// Deterministic scenery: villages, lighthouses, boats, palms and cloud puffs.
export function buildScenery() {
  const houses = [], boats = [], palms = [], clouds = [];
  let s = 424243;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const isl of ISLANDS) {
    const strip = stripOf(isl);
    for (let i = 0; i < isl.village; i++) {
      const a = rand() * Math.PI * 2, d = isl.r * (0.30 + rand() * 0.42);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      if (Math.hypot(x - strip.x, z - strip.z) < 320) continue;
      houses.push({ x, z, alt: terrainHeight(x, z), rot: rand() * Math.PI, hue: rand() });
    }
    for (let i = 0; i < 90; i++) {
      const a = rand() * Math.PI * 2, d = isl.r * (0.55 + rand() * 0.40);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const alt = terrainHeight(x, z);
      if (alt > 4 && alt < isl.h * 0.55) palms.push({ x, z, alt, lean: (rand() - 0.5) * 0.5, size: 0.8 + rand() * 0.7 });
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 16000 + 1200, z = (rand() - 0.5) * 15000 + 2600;
    if (terrainHeight(x, z) > 2) continue;
    boats.push({ x, z, hdg: rand() * Math.PI * 2, sail: rand() > 0.4 });
  }
  for (let i = 0; i < 130; i++) {
    clouds.push({
      x: (rand() - 0.5) * 22000 + 1200, z: (rand() - 0.5) * 20000 + 3000,
      alt: 520 + rand() * 700, scale: 130 + rand() * 320, seed: rand() * 10,
    });
  }
  return { houses, boats, palms, clouds };
}

export function distanceToStrip(px, pz, strip) {
  const along = (px - strip.x) * Math.sin(strip.hdg) + (pz - strip.z) * Math.cos(strip.hdg);
  const across = (px - strip.x) * Math.cos(strip.hdg) - (pz - strip.z) * Math.sin(strip.hdg);
  return { along, across, dist: Math.hypot(px - strip.x, pz - strip.z) };
}
