// HUD and instruments: big altitude / speed / heading readouts a thumbnail can
// read, a compass tape, and a lit instrument panel — airspeed, altimeter,
// artificial horizon, vertical speed, fuel and hull — drawn like flown brass
// and glass, not flat web widgets.

import { clamp, headingDeg, compassPoint } from './config.js';
import { ISLANDS, stripOf } from './world.js';

const INK = '#f7ecd2';
const AMBER = '#ffbe3c';
const TEAL = '#5ed1dc';

function panelBox(ctx, x, y, w, h, alpha) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = 'rgba(10,18,28,' + (alpha === undefined ? 0.62 : alpha) + ')';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,60,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bigReadout(ctx, x, y, label, value, unit, warn) {
  panelBox(ctx, x, y, 196, 84);
  ctx.textAlign = 'left';
  ctx.fillStyle = warn ? '#ff7a6b' : AMBER;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(label, x + 16, y + 26);
  ctx.fillStyle = warn ? '#ffb3a8' : INK;
  ctx.font = '800 44px ui-monospace, Menlo, monospace';
  ctx.fillText(value, x + 14, y + 68);
  const w = ctx.measureText(value).width;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(247,236,210,0.75)';
  ctx.fillText(unit, x + 20 + w, y + 68);
}

function gauge(ctx, cx, cy, r, label, frac, text, colour) {
  // Bezel, glass, tick ring, needle, digital window.
  const bezel = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r);
  bezel.addColorStop(0, '#3d4a5a');
  bezel.addColorStop(0.8, '#1c2634');
  bezel.addColorStop(1, '#0d141e');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = bezel; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,60,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = '#101a26'; ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    const inner = i % 5 === 0 ? 0.68 : 0.76;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
    ctx.strokeStyle = i >= 9 ? '#ff7a6b' : 'rgba(247,236,210,0.85)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78);
  ctx.strokeStyle = colour || AMBER;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#e8dcc0'; ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.font = '700 ' + Math.max(10, r * 0.24) + 'px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = INK;
  ctx.font = '800 ' + Math.max(12, r * 0.34) + 'px ui-monospace, monospace';
  ctx.fillText(text, cx, cy + r * 0.82);
  // Glass glint.
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.34, cy - r * 0.42, r * 0.42, r * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
}

function artificialHorizon(ctx, cx, cy, r, pitch, bank) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const dy = clamp(pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#3f7fbf';
  ctx.fillRect(-r * 1.6, -r * 1.6 + dy, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a36';
  ctx.fillRect(-r * 1.6, dy, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#f7ecd2';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, dy); ctx.lineTo(r * 1.6, dy); ctx.stroke();
  for (const k of [-2, -1, 1, 2]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, dy + k * r * 0.3);
    ctx.lineTo(r * 0.28, dy + k * r * 0.3);
    ctx.strokeStyle = 'rgba(247,236,210,0.7)';
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,190,60,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx, cy + r * 0.14); ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(247,236,210,0.85)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('ATTITUDE', cx, cy + r + 15);
}

export function drawHud(ctx, W, H, s) {
  const f = s.flight;
  const altFt = Math.round(f.alt * 3.281);
  const spdKt = Math.round(f.speed * 1.944);
  const hdg = headingDeg(f.hdg);

  // The three numbers the whole game is flown by — huge, top corners and centre.
  bigReadout(ctx, 18, 16, 'ALTITUDE', String(altFt), 'ft', f.alt < 60 && !f.onGround);
  bigReadout(ctx, W - 214, 16, 'AIRSPEED', String(spdKt), 'kt', f.stalled);
  panelBox(ctx, W / 2 - 118, 16, 236, 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('HEADING', W / 2, 42);
  ctx.fillStyle = INK;
  ctx.font = '800 44px ui-monospace, Menlo, monospace';
  ctx.fillText(String(hdg).padStart(3, '0') + '° ' + compassPoint(hdg), W / 2, 84);

  // Compass tape under the heading box.
  const tapeW = Math.min(560, W * 0.44), tapeX = W / 2 - tapeW / 2, tapeY = 108;
  panelBox(ctx, tapeX, tapeY, tapeW, 34, 0.5);
  ctx.save();
  ctx.beginPath(); ctx.rect(tapeX + 4, tapeY + 2, tapeW - 8, 30); ctx.clip();
  ctx.textAlign = 'center';
  for (let raw = Math.floor((hdg - 60) / 10) * 10; raw <= hdg + 60; raw += 10) {
    const deg = ((raw % 360) + 360) % 360;
    const x = W / 2 + (raw - hdg) / 60 * tapeW / 2;
    ctx.fillStyle = deg % 90 === 0 ? AMBER : 'rgba(247,236,210,0.85)';
    ctx.font = '700 ' + (deg % 90 === 0 ? 17 : 13) + 'px system-ui, sans-serif';
    ctx.fillText(deg % 90 === 0 ? compassPoint(deg) : String(deg / 10), x, tapeY + 23);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, tapeY + 34); ctx.lineTo(W / 2 + 7, tapeY + 34); ctx.lineTo(W / 2, tapeY + 24);
  ctx.closePath(); ctx.fill();

  // Objective card: sortie, rings, next target with bearing arrow and range.
  panelBox(ctx, 18, 116, 300, 118, 0.55);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('✉ ' + s.mission.name.toUpperCase(), 34, 144);
  ctx.fillStyle = INK;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(s.mission.from + ' → ' + s.mission.to, 34, 168);
  ctx.fillText('Post rings  ' + s.ringsHit + ' / ' + s.mission.rings, 34, 192);
  const mins = Math.floor(s.elapsed / 60), secs = Math.floor(s.elapsed % 60);
  ctx.fillText('Time ' + mins + ':' + String(secs).padStart(2, '0') + '   Par ' + Math.floor(s.mission.par / 60) + ':' + String(s.mission.par % 60).padStart(2, '0'), 34, 216);
  if (s.nextLabel) {
    const rel = s.nextBearing - f.hdg;
    const ax = 282, ay = 150;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(10, 12); ctx.lineTo(0, 5); ctx.lineTo(-10, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(s.nextLabel, ax, ay + 34);
    ctx.fillText((s.nextDist / 1000).toFixed(1) + ' km', ax, ay + 52);
  }

  // Score + mail sack, top right under airspeed.
  panelBox(ctx, W - 214, 116, 196, 74, 0.55);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('SCORE', W - 198, 142);
  ctx.fillStyle = INK;
  ctx.font = '800 32px ui-monospace, monospace';
  ctx.fillText(String(s.score), W - 198, 178);

  // Warnings that must read at a glance.
  const warnings = [];
  if (f.stalled) warnings.push(['STALL — nose down, add power', '#ff7a6b']);
  if (f.fuel < f.plane.tank * 0.18 && f.fuel > 0) warnings.push(['LOW FUEL', AMBER]);
  if (f.fuel <= 0 && !f.onGround) warnings.push(['TANK DRY — glide her in', '#ff7a6b']);
  if (f.hull < f.plane.hull * 0.35) warnings.push(['HULL CRITICAL', '#ff7a6b']);
  if (!f.gear && f.alt < 130 && f.vspeed < -2) warnings.push(['GEAR UP — press G', AMBER]);
  warnings.forEach(([text, colour], i) => {
    const y = 168 + i * 40;
    ctx.font = '800 24px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 36;
    panelBox(ctx, W / 2 - w / 2, y - 28, w, 38, 0.72);
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.fillText(text, W / 2, y);
  });
  if (f.messageTime > 0 && f.message) {
    ctx.font = '700 22px system-ui, sans-serif';
    const w = ctx.measureText(f.message).width + 40;
    panelBox(ctx, W / 2 - w / 2, H - 238, w, 42, 0.7);
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.fillText(f.message, W / 2, H - 210);
  }

  // Instrument panel along the bottom: five lit gauges + throttle quadrant.
  const panelH = 168;
  const grad = ctx.createLinearGradient(0, H - panelH, 0, H);
  grad.addColorStop(0, 'rgba(24,32,44,0.88)');
  grad.addColorStop(1, 'rgba(10,15,22,0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, H - panelH, W, panelH);
  ctx.fillStyle = 'rgba(255,190,60,0.55)';
  ctx.fillRect(0, H - panelH, W, 2.5);
  const cy = H - panelH / 2 - 6;
  const r = Math.min(62, W / 15);
  const spacing = Math.min(168, W / 7.6);
  const startX = W / 2 - spacing * 2.5;
  gauge(ctx, startX, cy, r, 'AIRSPEED kt', spdKt / 200, String(spdKt), f.stalled ? '#ff7a6b' : AMBER);
  artificialHorizon(ctx, startX + spacing, cy, r, f.pitch, f.bank);
  gauge(ctx, startX + spacing * 2, cy, r, 'ALTIMETER ft', (altFt % 1000) / 1000, String(altFt));
  gauge(ctx, startX + spacing * 3, cy, r, 'VERT SPEED', clamp(0.5 + f.vspeed / 36, 0, 1),
    (f.vspeed >= 0 ? '+' : '') + Math.round(f.vspeed * 197), TEAL);
  gauge(ctx, startX + spacing * 4, cy, r, 'FUEL', f.fuel / f.plane.tank,
    Math.round(f.fuel) + ' L', f.fuel < f.plane.tank * 0.18 ? '#ff7a6b' : '#7ee2a0');
  gauge(ctx, startX + spacing * 5, cy, r, 'HULL', Math.max(0, f.hull) / f.plane.hull,
    Math.max(0, Math.round(f.hull / f.plane.hull * 100)) + '%', f.hull < f.plane.hull * 0.35 ? '#ff7a6b' : '#7ee2a0');

  // Throttle quadrant + gear/flap lamps at the panel edges.
  const tx = 44, ty = H - panelH + 26, th = panelH - 58;
  panelBox(ctx, tx - 22, ty - 12, 74, th + 34, 0.55);
  ctx.fillStyle = 'rgba(247,236,210,0.25)';
  ctx.fillRect(tx, ty, 12, th);
  ctx.fillStyle = AMBER;
  ctx.fillRect(tx, ty + th * (1 - f.throttle), 12, th * f.throttle);
  ctx.beginPath();
  ctx.arc(tx + 6, ty + th * (1 - f.throttle), 13, 0, Math.PI * 2);
  ctx.fillStyle = '#e8dcc0'; ctx.fill();
  ctx.strokeStyle = '#7a5a2e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('THR ' + Math.round(f.throttle * 100) + '%', tx + 6, ty + th + 20);

  const lamp = (x, label, on, colour) => {
    ctx.beginPath(); ctx.arc(x, H - panelH + 44, 11, 0, Math.PI * 2);
    ctx.fillStyle = on ? colour : 'rgba(120,130,140,0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,236,210,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(label, x, H - panelH + 76);
  };
  lamp(W - 150, 'GEAR', f.gear, '#7ee2a0');
  lamp(W - 82, 'FLAPS', f.flaps, AMBER);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(247,236,210,0.75)';
  ctx.font = '600 14px system-ui, sans-serif';
  const windKt = Math.round(f.sky.wind * 1.944);
  ctx.fillText('Wind ' + windKt + ' kt from ' + String(f.sky.windFrom).padStart(3, '0') + '°', W - 34, H - 34);
  ctx.fillText(f.plane.name + ' · ' + f.sky.name, W - 34, H - 14);
}

// Chart of the archipelago (M): islands, strips, rings, and where you are.
export function drawMap(ctx, W, H, s) {
  const mw = Math.min(760, W * 0.72), mh = Math.min(560, H * 0.78);
  const mx = W / 2 - mw / 2, my = H / 2 - mh / 2;
  panelBox(ctx, mx, my, mw, mh, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('SALTIRE ARCHIPELAGO — MAIL CHART', W / 2, my + 38);
  const scale = Math.min(mw, mh) / 17500;
  const toMap = (x, z) => [W / 2 + (x - 1100) * scale, my + mh / 2 - (z - 2700) * scale];
  for (const isl of ISLANDS) {
    const [x, y] = toMap(isl.x, isl.z);
    ctx.beginPath();
    ctx.arc(x, y, isl.r * scale, 0, Math.PI * 2);
    ctx.fillStyle = isl.volcano > 0.7 ? '#6e5a63' : '#4e7d5a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,236,210,0.5)';
    ctx.stroke();
    const strip = stripOf(isl);
    const [sx, sy] = toMap(strip.x, strip.z);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-strip.hdg);
    ctx.fillStyle = '#f5efe0';
    ctx.fillRect(-2, -strip.len * scale / 2, 4, strip.len * scale);
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(isl.name, x, y - isl.r * scale - 8);
  }
  s.rings.forEach((ring, i) => {
    const [x, y] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(x, y, i === s.nextRing ? 10 : 7, 0, Math.PI * 2);
    ctx.strokeStyle = ring.hit ? '#6ee7a0' : i === s.nextRing ? AMBER : TEAL;
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  const [px, py] = toMap(s.flight.x, s.flight.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.flight.hdg);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Gold ring is next · M closes the chart', W / 2, my + mh - 18);
}
