// Screens over the live archipelago: title, hangar (seven mailplanes), the
// fourteen-sortie board, help, pause and the debrief stamp. Every screen returns
// its buttons so mouse, touch and keyboard all drive the same flow.

import { PLANES, SKIES, KEYS_HELP, GAME_TITLE, GAME_TAGLINE } from './config.js';
import { MISSIONS, medalFor } from './missions.js';

const INK = '#f7ecd2';
const AMBER = '#ffbe3c';

function shadePanel(ctx, x, y, w, h, alpha) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fillStyle = 'rgba(9,16,26,' + (alpha === undefined ? 0.78 : alpha) + ')';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,60,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function button(ctx, buttons, x, y, w, h, id, label, opts) {
  const o = opts || {};
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 11);
  ctx.fillStyle = o.primary ? '#c96a1e' : o.selected ? 'rgba(255,190,60,0.30)' : 'rgba(20,32,46,0.88)';
  ctx.fill();
  ctx.strokeStyle = o.selected || o.primary ? AMBER : 'rgba(247,236,210,0.45)';
  ctx.lineWidth = o.selected ? 2.6 : 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = o.primary ? '#fff6e0' : INK;
  ctx.font = (o.primary ? '800 ' : '700 ') + (o.font || 19) + 'px system-ui, sans-serif';
  ctx.fillText(label, x + w / 2, y + h / 2 + (o.font || 19) * 0.36);
  buttons.push({ x, y, w, h, id });
}

function statBar(ctx, x, y, w, label, frac) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(247,236,210,0.85)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = 'rgba(247,236,210,0.18)';
  ctx.beginPath(); ctx.roundRect(x + 86, y - 8, w - 86, 13, 6); ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.roundRect(x + 86, y - 8, (w - 86) * Math.max(0.04, Math.min(1, frac)), 13, 6); ctx.fill();
}

export function drawTitle(ctx, W, H, save, time) {
  const buttons = [];
  ctx.textAlign = 'center';
  // Postal-stamp title block.
  const tw = Math.min(820, W * 0.9);
  shadePanel(ctx, W / 2 - tw / 2, H * 0.07, tw, 196, 0.66);
  ctx.fillStyle = AMBER;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('✉  THE SALTIRE AIRMAIL SERVICE  ✉', W / 2, H * 0.07 + 40);
  ctx.fillStyle = INK;
  ctx.font = '900 ' + Math.min(88, W * 0.085) + 'px Georgia, serif';
  ctx.fillText(GAME_TITLE, W / 2, H * 0.07 + 116);
  ctx.fillStyle = 'rgba(247,236,210,0.92)';
  ctx.font = 'italic 600 23px Georgia, serif';
  ctx.fillText(GAME_TAGLINE, W / 2, H * 0.07 + 158);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.fillText('14 sorties · 7 mailplanes · 5 skies · thread the post rings, land on coral', W / 2, H * 0.07 + 184);

  const bw = 330, bh = 58, bx = W / 2 - bw / 2;
  let by = H * 0.47;
  button(ctx, buttons, bx, by, bw, bh, 'fly', '▶  FLY THE NEXT SORTIE', { primary: true, font: 21 });
  by += bh + 14;
  button(ctx, buttons, bx, by, bw, bh, 'sorties', 'SORTIE BOARD  (14)');
  by += bh + 14;
  button(ctx, buttons, bx, by, bw, bh, 'hangar', 'HANGAR  (7 PLANES)');
  by += bh + 14;
  button(ctx, buttons, bx, by, bw, bh, 'help', 'HOW TO FLY');

  const done = Object.keys(save.medals || {}).length;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(9,16,26,0.66)';
  const line = done > 0
    ? 'Medals earned: ' + done + ' / 14 · Best score ' + (save.bestScore || 0) + ' · W/S throttle · A/D bank · ↑/↓ pitch'
    : 'W/S throttle · A/D bank and turn · ↑/↓ pitch · F flaps · G gear · M chart';
  ctx.font = '700 16px system-ui, sans-serif';
  const w = ctx.measureText(line).width + 36;
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 52, w, 34, 9); ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(line, W / 2, H - 30);
  return buttons;
}

export function drawHangar(ctx, W, H, renderer, selected, time, save) {
  const buttons = [];
  ctx.fillStyle = 'rgba(7,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(1120, W * 0.94), ph = Math.min(640, H * 0.9);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  shadePanel(ctx, px, py, pw, ph, 0.92);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 30px Georgia, serif';
  ctx.fillText('THE HANGAR — seven mailplanes', px + 34, py + 52);

  const plane = PLANES[selected];
  // Portrait stage with sky gradient backdrop.
  const stageX = px + 34, stageY = py + 76, stageW = pw * 0.52, stageH = ph * 0.44;
  const grad = ctx.createLinearGradient(0, stageY, 0, stageY + stageH);
  grad.addColorStop(0, '#7a5a8c'); grad.addColorStop(0.6, '#e88ca0'); grad.addColorStop(1, '#f7c873');
  ctx.beginPath(); ctx.roundRect(stageX, stageY, stageW, stageH, 14);
  ctx.fillStyle = grad; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(stageX, stageY, stageW, stageH, 14); ctx.clip();
  ctx.fillStyle = '#2e7d8c';
  ctx.fillRect(stageX, stageY + stageH * 0.78, stageW, stageH * 0.22);
  renderer.drawPlanePortrait(plane, stageX + stageW / 2, stageY + stageH * 0.52, stageW / 33, time);
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.font = '900 40px Georgia, serif';
  ctx.fillText(plane.name, stageX + 6, stageY + stageH + 52);
  ctx.fillStyle = AMBER;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(plane.role, stageX + 6, stageY + stageH + 80);
  ctx.fillStyle = 'rgba(247,236,210,0.9)';
  ctx.font = '500 17px system-ui, sans-serif';
  wrapText(ctx, plane.blurb, stageX + 6, stageY + stageH + 110, stageW - 8, 23);

  const sx = px + pw * 0.58, sw = pw * 0.38;
  let sy = py + 104;
  statBar(ctx, sx, sy, sw, 'SPEED', plane.topSpeed / 100); sy += 34;
  statBar(ctx, sx, sy, sw, 'CLIMB', plane.climb / 16); sy += 34;
  statBar(ctx, sx, sy, sw, 'TURN', plane.turn / 1.45); sy += 34;
  statBar(ctx, sx, sy, sw, 'TANK', plane.tank / 160); sy += 34;
  statBar(ctx, sx, sy, sw, 'HULL', plane.hull / 150); sy += 34;
  statBar(ctx, sx, sy, sw, 'STALL', 1 - (plane.stall - 18) / 16); sy += 48;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(247,236,210,0.85)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Top ' + Math.round(plane.topSpeed * 1.944) + ' kt · Stall ' + Math.round(plane.stall * 1.944) + ' kt · Tank ' + plane.tank + ' L', sx, sy);

  // Plane selector chips.
  const chipW = (pw - 68 - 6 * 10) / 7;
  PLANES.forEach((p, i) => {
    button(ctx, buttons, px + 34 + i * (chipW + 10), py + ph - 118, chipW, 46, 'plane:' + i,
      p.name.replace('Salt ', ''), { selected: i === selected, font: 15 });
  });
  button(ctx, buttons, px + 34, py + ph - 58, 200, 44, 'back', '← BACK');
  button(ctx, buttons, px + pw - 320, py + ph - 58, 286, 44, 'fly', 'FLY THIS PLANE ▶', { primary: true });
  return buttons;
}

export function drawSorties(ctx, W, H, selected, save) {
  const buttons = [];
  ctx.fillStyle = 'rgba(7,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(1180, W * 0.95), ph = Math.min(660, H * 0.92);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  shadePanel(ctx, px, py, pw, ph, 0.92);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 30px Georgia, serif';
  ctx.fillText('SORTIE BOARD — fourteen mail runs', px + 34, py + 52);
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Thread every post ring, then land on the destination strip. Fuel, hull and the landing grade make the score.', px + 34, py + 80);

  const cols = 2, rows = 7;
  const cw = (pw - 68 - 16) / cols, ch = (ph - 190) / rows;
  MISSIONS.forEach((m, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    const x = px + 34 + col * (cw + 16), y = py + 98 + row * ch;
    const sky = SKIES.find((s) => s.id === m.sky);
    ctx.beginPath(); ctx.roundRect(x, y + 3, cw, ch - 7, 10);
    ctx.fillStyle = i === selected ? 'rgba(255,190,60,0.20)' : 'rgba(20,32,46,0.85)';
    ctx.fill();
    ctx.strokeStyle = i === selected ? AMBER : 'rgba(247,236,210,0.3)';
    ctx.lineWidth = i === selected ? 2.4 : 1.2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(m.id + '. ' + m.name, x + 14, y + 27);
    ctx.fillStyle = 'rgba(247,236,210,0.82)';
    ctx.font = '600 13.5px system-ui, sans-serif';
    ctx.fillText(m.from + ' → ' + m.to + ' · ' + m.rings + ' rings · ' + sky.name, x + 14, y + 47);
    const medal = (save.medals || {})[m.id];
    if (medal) {
      ctx.textAlign = 'right';
      ctx.fillStyle = medal === 'GOLD' ? '#ffd166' : medal === 'SILVER' ? '#dfe6ee' : '#e0a370';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText('● ' + medal, x + cw - 14, y + 27);
    }
    buttons.push({ x, y: y + 3, w: cw, h: ch - 7, id: 'mission:' + i });
  });

  const m = MISSIONS[selected];
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('✉ ' + m.mail, px + 34, py + ph - 66);
  ctx.fillStyle = 'rgba(247,236,210,0.9)';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillText(m.brief, px + 34, py + ph - 42);
  button(ctx, buttons, px + pw - 320, py + ph - 58, 286, 44, 'fly', 'TAKE OFF ▶', { primary: true });
  button(ctx, buttons, px + 34, py + 18, 120, 40, 'back', '← BACK', { font: 15 });
  return buttons;
}

export function drawHelp(ctx, W, H) {
  const buttons = [];
  ctx.fillStyle = 'rgba(7,12,20,0.6)';
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(760, W * 0.92), ph = Math.min(620, H * 0.9);
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  shadePanel(ctx, px, py, pw, ph, 0.94);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 30px Georgia, serif';
  ctx.fillText('HOW TO FLY THE POST', px + 36, py + 56);
  ctx.fillStyle = INK;
  ctx.font = '500 17px system-ui, sans-serif';
  const lines = [
    'Full throttle (W), ease the nose up at flying speed, gear up (G).',
    'Thread the gold post ring, then the next — the arrow and chart (M) guide you.',
    'Watch fuel and hull: both are decisions, not decorations.',
    'Land on the destination strip: slow, aligned, gentle sink. A greaser pays.',
    'Too slow and she stalls — nose down, add power, let speed rebuild.',
  ];
  lines.forEach((line, i) => ctx.fillText('•  ' + line, px + 36, py + 98 + i * 27));
  let y = py + 98 + lines.length * 27 + 26;
  for (const [key, what] of KEYS_HELP) {
    ctx.fillStyle = AMBER;
    ctx.font = '800 16px ui-monospace, monospace';
    ctx.fillText(key, px + 36, y);
    ctx.fillStyle = INK;
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText(what, px + 300, y);
    y += 27;
  }
  button(ctx, buttons, W / 2 - 130, py + ph - 64, 260, 46, 'back', '← BACK', { primary: true });
  return buttons;
}

export function drawDebrief(ctx, W, H, result, mission) {
  const buttons = [];
  ctx.fillStyle = 'rgba(7,12,20,0.45)';
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(680, W * 0.92), ph = 540;
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  shadePanel(ctx, px, py, pw, ph, 0.94);
  ctx.textAlign = 'center';
  const medal = result.landed ? medalFor(result.score, mission) : null;
  ctx.fillStyle = AMBER;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('✉  SALTIRE AIRMAIL — SORTIE REPORT  ✉', W / 2, py + 44);
  ctx.fillStyle = INK;
  ctx.font = '900 42px Georgia, serif';
  ctx.fillText(result.crashed ? 'MAIL RECOVERED, PLANE LESS SO' : result.landed ? 'DELIVERED!' : 'SORTIE ENDED', W / 2, py + 96);
  ctx.font = 'italic 600 19px Georgia, serif';
  ctx.fillStyle = 'rgba(247,236,210,0.9)';
  ctx.fillText(mission.name + ' · ' + mission.mail, W / 2, py + 128);

  if (medal) {
    ctx.save();
    ctx.translate(W / 2, py + 196);
    ctx.rotate(-0.06);
    ctx.strokeStyle = medal === 'GOLD' ? '#ffd166' : medal === 'SILVER' ? '#dfe6ee' : '#e0a370';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(-150, -34, 300, 68, 12); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = '900 36px Georgia, serif';
    ctx.fillText(medal + ' MEDAL', 0, 13);
    ctx.restore();
  }

  const rows = [
    ['Post rings threaded', result.ringsHit + ' / ' + mission.rings],
    ['Landing', { greaser: 'Greaser — barely a whisper', firm: 'Firm and honest', rough: 'Rough bounce', crash: 'Crash', none: '—' }[result.landing]],
    ['Time', Math.floor(result.seconds / 60) + ':' + String(Math.floor(result.seconds % 60)).padStart(2, '0') + '  (par ' + Math.floor(mission.par / 60) + ':' + String(mission.par % 60).padStart(2, '0') + ')'],
    ['Fuel remaining', Math.round(result.fuelLeft) + ' L'],
    ['Hull remaining', Math.max(0, Math.round(result.hullLeft)) + '%'],
  ];
  let y = py + 268;
  ctx.font = '600 18px system-ui, sans-serif';
  for (const [k, v] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(247,236,210,0.8)';
    ctx.fillText(k, px + 70, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(v, px + pw - 70, y);
    y += 32;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '900 44px ui-monospace, monospace';
  ctx.fillText(String(result.score), W / 2, y + 26);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('SCORE', W / 2, y + 48);

  button(ctx, buttons, px + 46, py + ph - 66, 250, 48, 'again', 'FLY IT AGAIN');
  button(ctx, buttons, px + pw - 296, py + ph - 66, 250, 48, 'next', 'NEXT SORTIE ▶', { primary: true });
  return buttons;
}

export function drawPause(ctx, W, H) {
  const buttons = [];
  ctx.fillStyle = 'rgba(7,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  const pw = 420, ph = 360, px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  shadePanel(ctx, px, py, pw, ph, 0.94);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 40px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, py + 70);
  ctx.fillStyle = 'rgba(247,236,210,0.85)';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillText('The mail waits for no one. Well — briefly.', W / 2, py + 102);
  button(ctx, buttons, px + 60, py + 136, pw - 120, 52, 'resume', 'RESUME', { primary: true });
  button(ctx, buttons, px + 60, py + 202, pw - 120, 52, 'restart', 'RESTART SORTIE');
  button(ctx, buttons, px + 60, py + 268, pw - 120, 52, 'quit', 'ABANDON TO TITLE');
  return buttons;
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word; yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}
