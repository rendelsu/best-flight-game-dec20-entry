// SALTFIRE POST — static data: the seven mail planes, five skies, tuning constants.
// A dawn airmail service over a volcanic archipelago: thread the post rings, mind the
// fuel and the crosswind, and put her down gently on a strip of crushed coral.

export const GAME_TITLE = 'SALTFIRE POST';
export const GAME_TAGLINE = 'Dawn mail over a volcanic archipelago';
export const STEP = 1 / 60;
export const SAVE_KEY = 'saltfire-post-save-v1';

// Each plane trades speed, climb, turn, stall margin, tank and toughness differently,
// so the right mount depends on the sortie: short hops favour the nimble kites,
// long over-water legs want tank and cruise.
export const PLANES = [
  { id: 'tern', name: 'Tern Kite', role: 'Trainer / short hops', topSpeed: 52, cruise: 38, climb: 7.5, turn: 1.25, stall: 19, tank: 62, hull: 70, paint: '#e8b13c', trim: '#274156', blurb: 'Forgiving little high-wing kite. Stalls like a sigh, sips fuel, hates a headwind.' },
  { id: 'petrel', name: 'Petrel', role: 'All-round mailplane', topSpeed: 63, cruise: 47, climb: 9.0, turn: 1.05, stall: 22, tank: 88, hull: 85, paint: '#d95f43', trim: '#f3e3c2', blurb: 'The service workhorse: honest speed, honest climb, room for two mail sacks.' },
  { id: 'skua', name: 'Skua', role: 'Fast courier', topSpeed: 78, cruise: 61, climb: 11.5, turn: 0.92, stall: 27, tank: 96, hull: 80, paint: '#3e7cb1', trim: '#eaf2f8', blurb: 'Built to beat the ferry. Quick and eager, but she lands hot and drinks at full chat.' },
  { id: 'albatross', name: 'Albatross', role: 'Long over-water legs', topSpeed: 70, cruise: 58, climb: 8.0, turn: 0.78, stall: 24, tank: 150, hull: 110, paint: '#e9e4d8', trim: '#b3402e', blurb: 'A patient glider with a tank like a bathtub. Turns like a church, flies all morning.' },
  { id: 'kestrel', name: 'Kestrel', role: 'Ring runner', topSpeed: 72, cruise: 54, climb: 12.5, turn: 1.35, stall: 25, tank: 78, hull: 72, paint: '#5b8c5a', trim: '#f2d492', blurb: 'Twitchy, climb-hungry, and born for threading post rings between the peaks.' },
  { id: 'cormorant', name: 'Cormorant', role: 'Rough-strip hauler', topSpeed: 58, cruise: 44, climb: 8.6, turn: 0.88, stall: 20, tank: 118, hull: 140, paint: '#6b4f8f', trim: '#e8b13c', blurb: 'Fat tyres, sprung gear, a hull that shrugs off coral strips and bad decisions.' },
  { id: 'comet', name: 'Salt Comet', role: 'Prototype racer', topSpeed: 94, cruise: 76, climb: 15.0, turn: 1.12, stall: 31, tank: 84, hull: 62, paint: '#c22f4e', trim: '#ffd166', blurb: 'The postmaster\'s folly: terrifyingly fast, thirsty, and fragile as a wine glass.' },
];

// Five skies. Wind is a vector the pilot must crab against; gusts and visibility
// change how a sortie feels more than any stat on the plane card.
export const SKIES = [
  { id: 'dawn', name: 'First Light', wind: 2.5, windFrom: 70, gust: 0.6, fog: 0.10, sun: 0.16, cloud: 0.25, rain: 0,
    sky: ['#2b3a67', '#7a5a8c', '#e88ca0', '#f7c873'], sea: ['#1d4e5f', '#2e7d8c'], glow: '#ffd9a0' },
  { id: 'morning', name: 'Trade-Wind Morning', wind: 6.5, windFrom: 95, gust: 1.6, fog: 0.04, sun: 0.42, cloud: 0.35, rain: 0,
    sky: ['#2f6fb4', '#6db3e8', '#bfe3f2', '#eef7ee'], sea: ['#14586e', '#2a93a8'], glow: '#fff3c4' },
  { id: 'golden', name: 'Golden Hour', wind: 4.0, windFrom: 250, gust: 1.0, fog: 0.08, sun: 0.10, cloud: 0.45, rain: 0,
    sky: ['#3a2e5c', '#8c4a6e', '#e2703a', '#f7b733'], sea: ['#274b63', '#7d6a7a'], glow: '#ffb347' },
  { id: 'squall', name: 'Squall Line', wind: 11.0, windFrom: 130, gust: 4.2, fog: 0.22, sun: 0.30, cloud: 0.85, rain: 1,
    sky: ['#26313d', '#46586a', '#71879a', '#a8b8c4'], sea: ['#17333f', '#2c5a66'], glow: '#cfd8dc' },
  { id: 'dusk', name: 'Violet Dusk', wind: 3.5, windFrom: 310, gust: 0.8, fog: 0.14, sun: -0.02, cloud: 0.30, rain: 0,
    sky: ['#171233', '#3d2b63', '#7a3b69', '#e07a5f'], sea: ['#14273f', '#2c4a63'], glow: '#f2a65a' },
];

export const KEYS_HELP = [
  ['W / S or Shift / Ctrl', 'Throttle up / down'],
  ['A D or ← →', 'Bank and turn'],
  ['↑ ↓ (or mouse drag)', 'Pitch nose down / up'],
  ['F', 'Flaps (slower stall, more drag)'],
  ['G', 'Landing gear'],
  ['Space', 'Wheel brakes / air brake'],
  ['C', 'Camera: chase / cockpit / tower'],
  ['M', 'Map of the archipelago'],
  ['P or Esc', 'Pause'],
  ['R', 'Restart sortie'],
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(rad) {
  const d = Math.round((rad * 180 / Math.PI) % 360);
  return ((d % 360) + 360) % 360;
}
export function compassPoint(deg) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(deg / 45) % 8];
}
