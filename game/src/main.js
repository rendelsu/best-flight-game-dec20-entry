// SALTFIRE POST — game loop and flow: title over a live dawn circuit, hangar,
// sortie board, the flight itself (rings, fuel, damage, graded landings), pause,
// chart, debrief, and progress saved between visits.

import { PLANES, SKIES, SAVE_KEY, clamp, wrapAngle } from './config.js';
import { MISSIONS, scoreSortie, medalFor } from './missions.js';
import { buildScenery, islandByName, stripOf, layRingCourse, terrainHeight } from './world.js';
import { newFlight, placeAirborne, stepFlight, checkRing, judgeStripArrival } from './flight.js';
import { createRenderer } from './render.js';
import { drawHud, drawMap } from './hud.js';
import { drawTitle, drawHangar, drawSorties, drawHelp, drawDebrief, drawPause } from './screens.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { shotPlan } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const ctx = renderer.ctx;
const input = createInput(canvas);
const audio = createAudio();
const scenery = buildScenery();

const params = new URLSearchParams(location.search);
const shot = shotPlan(params.get('shot'));

let save = { medals: {}, bestScore: 0, plane: 1, mission: 0 };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = Object.assign(save, JSON.parse(raw));
} catch { /* private mode: fly without a logbook */ }
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

let screen = 'title'; // title | hangar | sorties | help | fly | pause | debrief
let planeIdx = clamp(save.plane || 0, 0, PLANES.length - 1);
let missionIdx = clamp(save.mission || 0, 0, MISSIONS.length - 1);
let buttons = [];
let time = 0;
let showMap = false;
let camMode = 'chase';
let stallHornAt = 0;

// --- sortie state ---
let flight = null, rings = [], nextRing = 0, ringsHit = 0;
let mission = MISSIONS[missionIdx], destStrip = null, fromStrip = null;
let elapsed = 0, timerRunning = false, endTimer = -1, result = null;
let centredBonus = 0;

function skyOf(m) { return SKIES.find((s) => s.id === m.sky) || SKIES[0]; }

function startSortie() {
  mission = MISSIONS[missionIdx];
  const sky = skyOf(mission);
  fromStrip = stripOf(islandByName(mission.from));
  destStrip = stripOf(islandByName(mission.to));
  rings = layRingCourse(fromStrip, destStrip, mission.rings, mission.ringAlt, mission.id * 31 + 7);
  flight = newFlight(PLANES[planeIdx], sky, fromStrip);
  nextRing = 0; ringsHit = 0; centredBonus = 0;
  elapsed = 0; timerRunning = false; endTimer = -1; result = null;
  showMap = false; camMode = 'chase';
  renderer.resetCamera();
  screen = 'fly';
  statusEl.textContent = mission.name + ': fly from ' + mission.from + ' to ' + mission.to +
    ', thread ' + mission.rings + ' post rings, land on the strip.';
}

function liveScore() {
  return ringsHit * 160 + centredBonus;
}

function finishSortie(crashed) {
  const arrival = judgeStripArrival(flight, destStrip);
  const delivered = !crashed && arrival.onStrip;
  result = {
    ringsHit, landed: delivered, crashed,
    landing: flight.landingGrade,
    seconds: elapsed,
    fuelLeft: flight.fuel,
    hullLeft: flight.hull,
    score: 0,
  };
  result.score = scoreSortie(result, mission) + centredBonus;
  if (delivered) {
    const medal = medalFor(result.score, mission);
    const order = { BRONZE: 1, SILVER: 2, GOLD: 3 };
    if (medal && (order[medal] || 0) > (order[save.medals[mission.id]] || 0)) {
      save.medals[mission.id] = medal;
    }
    if (result.score > save.bestScore) save.bestScore = result.score;
    save.mission = Math.min(MISSIONS.length - 1, missionIdx + 1);
    persist();
    audio.fanfare();
  }
  screen = 'debrief';
}

// --- scenic circuit behind the menus: a Petrel circling Brinehaven at dawn ---
const scenicMission = MISSIONS[0];
const scenicRings = layRingCourse(
  stripOf(islandByName(scenicMission.from)), stripOf(islandByName(scenicMission.to)),
  scenicMission.rings, scenicMission.ringAlt, 99);
const scenicFlight = placeAirborne(
  newFlight(PLANES[1], SKIES[0], stripOf(islandByName('Brinehaven'))),
  -1500, -900, 330, 0.8, 46, 0.68);
scenicFlight.gear = false;

function stepScenic(dt) {
  const a = time * 0.045;
  const cx = 500, cz = 900, radius = 2600;
  scenicFlight.x = cx + Math.cos(a) * radius;
  scenicFlight.z = cz + Math.sin(a) * radius;
  scenicFlight.alt = 340 + Math.sin(time * 0.22) * 55;
  scenicFlight.hdg = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2;
  scenicFlight.hdg = Math.atan2(Math.cos(a + 0.01) - Math.cos(a), Math.sin(a + 0.01) - Math.sin(a));
  scenicFlight.bank = 0.42;
  scenicFlight.pitch = Math.cos(time * 0.22) * 0.05;
  scenicFlight.speed = 47;
  scenicFlight.propAngle += dt * 42;
  scenicFlight.throttle = 0.68;
}

function nextTarget() {
  if (nextRing < rings.length) {
    const r = rings[nextRing];
    return { x: r.x, z: r.z, label: 'RING ' + (nextRing + 1) };
  }
  return { x: destStrip.x, z: destStrip.z, label: mission.to.toUpperCase() };
}

function stepFly(dt) {
  const ctl = input.poll();
  const prev = { x: flight.x, z: flight.z, alt: flight.alt };
  const event = stepFlight(flight, ctl, dt);
  if (!timerRunning && (flight.throttle > 0.15 || flight.airborne)) timerRunning = true;
  if (timerRunning && endTimer < 0) elapsed += dt;
  audio.update(flight.throttle, flight.speed, true);
  if (flight.stalled && time - stallHornAt > 0.55) { audio.stallHorn(); stallHornAt = time; }

  // Ring threading, in order — the gold one is always next.
  if (nextRing < rings.length && flight.airborne) {
    const hit = checkRing(flight, rings[nextRing], prev);
    if (hit) {
      rings[nextRing].hit = true;
      ringsHit += 1;
      nextRing += 1;
      if (hit.centred) centredBonus += 40;
      audio.ringChime(hit.centred);
      flight.message = hit.centred
        ? 'Dead centre! Post ring ' + ringsHit + ' of ' + mission.rings
        : 'Through! Post ring ' + ringsHit + ' of ' + mission.rings;
      flight.messageTime = 2.6;
      if (nextRing >= rings.length) {
        flight.message = 'All rings threaded — bring her home to ' + mission.to;
        flight.messageTime = 4;
      }
    }
  }

  if (event === 'crashed') {
    audio.touchdown('crash');
    if (endTimer < 0) endTimer = 1.7;
  } else if (event === 'landed') {
    audio.touchdown(flight.landingGrade);
    const arrival = judgeStripArrival(flight, destStrip);
    if (arrival.onStrip && timerRunning && elapsed > 8) {
      if (endTimer < 0) endTimer = 1.4; // roll to a stop, then the report
      flight.message = arrival.aligned
        ? flight.message
        : 'Down at ' + mission.to + ' — crossways, but down. Delivered!';
      flight.messageTime = 3;
    } else if (flight.speed < 3) {
      flight.message = 'Down safe, but this is not ' + mission.to + ' — take off and finish the run';
      flight.messageTime = 4.5;
    }
  }
  // Rolling to a stop on the destination strip completes the delivery.
  if (endTimer > 0) {
    endTimer -= dt;
    if (endTimer <= 0) finishSortie(flight.crashed);
  }
  // A pilot who lands elsewhere and takes off again resumes the sortie.
  if (flight.airborne) flight.landed = false;
}

function handleAction(action) {
  audio.unlock();
  if (action === 'pointer') {
    const p = input.state.pointer;
    if (!p) return;
    const hit = buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (hit) { audio.click(); handleButton(hit.id); }
    return;
  }
  if (screen === 'fly') {
    if (action === 'flaps') { flight.flaps = !flight.flaps; flight.message = flight.flaps ? 'Flaps down' : 'Flaps up'; flight.messageTime = 1.6; }
    if (action === 'gear' && !flight.onGround) { flight.gear = !flight.gear; flight.message = flight.gear ? 'Gear down — three greens' : 'Gear up'; flight.messageTime = 1.6; }
    if (action === 'camera') camMode = camMode === 'chase' ? 'cockpit' : camMode === 'cockpit' ? 'tower' : 'chase';
    if (action === 'cam1') camMode = 'chase';
    if (action === 'cam2') camMode = 'cockpit';
    if (action === 'cam3') camMode = 'tower';
    if (action === 'map') showMap = !showMap;
    if (action === 'pause') screen = 'pause';
    if (action === 'restart') startSortie();
    if (action === 'throttleTapUp') flight.throttle = clamp(flight.throttle + 0.15, 0, 1);
    if (action === 'throttleTapDown') flight.throttle = clamp(flight.throttle - 0.15, 0, 1);
  } else if (screen === 'pause') {
    if (action === 'pause' || action === 'confirm') screen = 'fly';
    if (action === 'restart') startSortie();
  } else {
    if (action === 'pause') screen = 'title';
    if (action === 'confirm') {
      if (screen === 'title' || screen === 'sorties' || screen === 'hangar') startSortie();
      else if (screen === 'debrief') { missionIdx = Math.min(MISSIONS.length - 1, missionIdx + 1); startSortie(); }
    }
  }
}

function handleButton(id) {
  if (id === 'fly') { save.plane = planeIdx; persist(); startSortie(); }
  else if (id === 'sorties') screen = 'sorties';
  else if (id === 'hangar') screen = 'hangar';
  else if (id === 'help') screen = 'help';
  else if (id === 'back') screen = 'title';
  else if (id === 'resume') screen = 'fly';
  else if (id === 'restart' || id === 'again') startSortie();
  else if (id === 'quit') screen = 'title';
  else if (id === 'next') { missionIdx = Math.min(MISSIONS.length - 1, missionIdx + 1); startSortie(); }
  else if (id.startsWith('plane:')) { planeIdx = Number(id.slice(6)); save.plane = planeIdx; persist(); }
  else if (id.startsWith('mission:')) { missionIdx = Number(id.slice(8)); save.mission = missionIdx; persist(); }
}

// Menu arrow-key navigation.
window.addEventListener('keydown', (e) => {
  if (screen === 'hangar') {
    if (e.code === 'ArrowRight') planeIdx = (planeIdx + 1) % PLANES.length;
    if (e.code === 'ArrowLeft') planeIdx = (planeIdx + PLANES.length - 1) % PLANES.length;
  } else if (screen === 'sorties') {
    if (e.code === 'ArrowDown') missionIdx = Math.min(MISSIONS.length - 1, missionIdx + 1);
    if (e.code === 'ArrowUp') missionIdx = Math.max(0, missionIdx - 1);
  }
});

// --- screenshot staging: real sortie, composed moment, frozen frame ---
function stageShot() {
  planeIdx = shot.plane;
  missionIdx = shot.mission;
  startSortie();
  screen = shot.screen;
  camMode = shot.camMode;
  time = 26.4;
  if (shot.place === 'scenic') {
    stepScenic(0);
    return;
  }
  ringsHit = shot.ringsHit;
  nextRing = shot.ringsHit;
  rings.forEach((r, i) => { r.hit = i < shot.ringsHit; });
  elapsed = 96;
  timerRunning = true;
  let target, hdg;
  if (shot.place === 'beforeLastRing' || shot.place === 'beforeRing') {
    const ring = rings[shot.place === 'beforeLastRing' ? rings.length - 1 : shot.ring];
    nextRing = rings.indexOf(ring);
    ringsHit = nextRing;
    rings.forEach((r, i) => { r.hit = i < nextRing; });
    hdg = ring.hdg;
    target = { x: ring.x, z: ring.z, alt: ring.alt };
  } else { // finalApproach
    nextRing = rings.length;
    ringsHit = rings.length;
    rings.forEach((r) => { r.hit = true; });
    hdg = destStrip.hdg;
    target = { x: destStrip.x, z: destStrip.z, alt: destStrip.alt };
  }
  const x = target.x - Math.sin(hdg) * shot.back;
  const z = target.z - Math.cos(hdg) * shot.back;
  const alt = Math.max(target.alt + shot.altAbove, terrainHeight(x, z) + 55);
  placeAirborne(flight, x, z, alt, hdg, PLANES[planeIdx].cruise, shot.throttle);
  flight.bank = shot.bank || 0;
  flight.pitch = shot.pitch || 0;
  flight.gear = !!shot.gear;
  flight.flaps = !!shot.flaps;
  flight.fuel = PLANES[planeIdx].tank * 0.68;
  flight.hull = PLANES[planeIdx].hull * 0.92;
  flight.propAngle = 1.1;
  flight.message = '';
  renderer.resetCamera();
}

if (shot) stageShot();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot) dt = 0; else time += dt;
  const W = renderer.width, H = renderer.height;

  for (const action of input.takeActions()) if (!shot) handleAction(action);

  if (screen === 'fly' || screen === 'pause' || screen === 'debrief') {
    if (screen === 'fly' && !shot) {
      // Fixed-step the flight model so handling is identical at any refresh rate.
      let remain = dt;
      while (remain > 0) {
        const step = Math.min(remain, 1 / 60);
        stepFly(step);
        remain -= step;
        if (screen !== 'fly') break;
      }
    }
    const target = nextTarget();
    renderer.draw({
      flight, sky: flight.sky, scenery, rings, nextRing,
      camMode, destStrip, time, frozen: !!shot,
    });
    drawHud(ctx, W, H, {
      flight, mission, ringsHit, elapsed, score: liveScore(),
      nextLabel: target.label,
      nextDist: Math.hypot(target.x - flight.x, target.z - flight.z),
      nextBearing: Math.atan2(target.x - flight.x, target.z - flight.z),
    });
    if (showMap) drawMap(ctx, W, H, { flight, rings, nextRing });
    buttons = [];
    if (screen === 'pause') buttons = drawPause(ctx, W, H);
    if (screen === 'debrief' && result) buttons = drawDebrief(ctx, W, H, result, mission);
  } else {
    if (!shot) stepScenic(dt);
    renderer.draw({
      flight: scenicFlight, sky: SKIES[0], scenery, rings: scenicRings, nextRing: 1,
      camMode: 'chase', destStrip: stripOf(islandByName('Kelpwick')), time, frozen: !!shot, shiftX: -W * 0.23,
    });
    if (screen === 'title') buttons = drawTitle(ctx, W, H, save, time);
    else if (screen === 'hangar') buttons = drawHangar(ctx, W, H, renderer, planeIdx, shot ? 26.4 : time, save);
    else if (screen === 'sorties') buttons = drawSorties(ctx, W, H, missionIdx, save);
    else if (screen === 'help') buttons = drawHelp(ctx, W, H);
  }
}
requestAnimationFrame(frame);
