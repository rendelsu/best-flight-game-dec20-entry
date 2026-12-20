// Renderer: a hand-rolled perspective painter over the archipelago — heightfield
// islands with volcanic cones, a sparkling salt sea, coral strips with edge lights,
// glowing post rings, villages, lighthouses, boats, clouds and a low-poly mailplane
// built from shaded faces so she banks, pitches and lands like a real aeroplane.

import { clamp, lerp } from './config.js';
import { ISLANDS, terrainHeight, stripOf } from './world.js';

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function css(c, alpha) {
  return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (alpha === undefined ? 1 : alpha) + ')';
}
function shade(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// --- small vector helpers (plain arrays, allocation-light enough for a painter) ---
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function planeBasis(f) {
  const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
  const fwd = [Math.sin(f.hdg) * cp, sp, Math.cos(f.hdg) * cp];
  let right = [Math.cos(f.hdg), 0, -Math.sin(f.hdg)];
  let up = norm(cross(fwd, right));
  right = norm(cross(up, fwd));
  const cb = Math.cos(f.bank), sb = Math.sin(f.bank);
  const r2 = [right[0] * cb + up[0] * sb, right[1] * cb + up[1] * sb, right[2] * cb + up[2] * sb];
  const u2 = [up[0] * cb - right[0] * sb, up[1] * cb - right[1] * sb, up[2] * cb - right[2] * sb];
  return { fwd, right: r2, up: u2 };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 720;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Camera state is smoothed so it never fights the pilot.
  const cam = { pos: [0, 200, -60], hdg: 0, pitch: 0, init: false };

  function cameraFor(state) {
    const f = state.flight;
    const basis = planeBasis(f);
    let pos, hdg, pitch;
    if (state.camMode === 'cockpit') {
      pos = [f.x + basis.fwd[0] * 2.2 + basis.up[0] * 1.7,
             f.alt + basis.fwd[1] * 2.2 + basis.up[1] * 1.7,
             f.z + basis.fwd[2] * 2.2 + basis.up[2] * 1.7];
      hdg = f.hdg; pitch = f.pitch;
      cam.pos = pos; cam.hdg = hdg; cam.pitch = pitch; cam.init = true;
    } else if (state.camMode === 'tower') {
      const s = state.destStrip;
      pos = [s.x + 260, s.alt + 90, s.z - 260];
      const dx = f.x - pos[0], dz = f.z - pos[2];
      hdg = Math.atan2(dx, dz);
      pitch = clamp(Math.atan2(f.alt - pos[1], Math.hypot(dx, dz)), -0.5, 0.5);
      cam.pos = pos; cam.hdg = hdg; cam.pitch = pitch; cam.init = true;
    } else {
      // Chase: behind, above and a touch to port, so the fuselage reads in 3/4 view.
      const back = 37, up = 11.5, side = -9.5;
      pos = [f.x - basis.fwd[0] * back + basis.up[0] * up + basis.right[0] * side,
             f.alt - basis.fwd[1] * back + basis.up[1] * up + basis.right[1] * side,
             f.z - basis.fwd[2] * back + basis.up[2] * up + basis.right[2] * side];
      const groundAtCam = terrainHeight(pos[0], pos[2]) + 6;
      if (pos[1] < groundAtCam) pos[1] = groundAtCam;
      hdg = f.hdg; pitch = f.pitch * 0.55 - 0.055;
      if (!cam.init) { cam.pos = pos; cam.hdg = hdg; cam.pitch = pitch; cam.init = true; }
      const k = state.frozen ? 1 : 0.16;
      cam.pos = [lerp(cam.pos[0], pos[0], k), lerp(cam.pos[1], pos[1], k), lerp(cam.pos[2], pos[2], k)];
      let dh = hdg - cam.hdg;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      cam.hdg += dh * (state.frozen ? 1 : 0.22);
      cam.pitch = lerp(cam.pitch, pitch, state.frozen ? 1 : 0.22);
    }
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const fwd = [Math.sin(cam.hdg) * cp, sp, Math.cos(cam.hdg) * cp];
    let right = [Math.cos(cam.hdg), 0, -Math.sin(cam.hdg)];
    const up = norm(cross(fwd, right));
    right = norm(cross(up, fwd));
    // Bank the horizon a little with the plane in chase view — felt, not fought.
    if (state.camMode === 'chase') {
      const b = f.bank * 0.38, cb = Math.cos(b), sb = Math.sin(b);
      const r2 = [right[0] * cb + up[0] * sb, right[1] * cb + up[1] * sb, right[2] * cb + up[2] * sb];
      const u2 = [up[0] * cb - right[0] * sb, up[1] * cb - right[1] * sb, up[2] * cb - right[2] * sb];
      return { pos: cam.pos, fwd, right: r2, up: u2 };
    }
    return { pos: cam.pos, fwd, right, up };
  }

  function makeProjector(c, shiftX) {
    const focal = H * 0.86;
    const cx = W / 2 + (shiftX || 0), cy = H * 0.46;
    return {
      toCam(p) {
        const d = sub(p, c.pos);
        return [dot(d, c.right), dot(d, c.up), dot(d, c.fwd)];
      },
      project(p) {
        const d = sub(p, c.pos);
        const z = dot(d, c.fwd);
        if (z < 1.5) return null;
        return [cx + dot(d, c.right) / z * focal, cy - dot(d, c.up) / z * focal, z];
      },
      focal, cx, cy,
    };
  }

  // Clip a camera-space polygon against the near plane, then project it.
  function drawPolyCam(proj, pts, fill) {
    let poly = pts;
    const clipped = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const aIn = a[2] > 2, bIn = b[2] > 2;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (2 - a[2]) / (b[2] - a[2]);
        clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 2]);
      }
    }
    if (clipped.length < 3) return;
    ctx.beginPath();
    clipped.forEach((p, i) => {
      const sx = proj.cx + p[0] / p[2] * proj.focal;
      const sy = proj.cy - p[1] / p[2] * proj.focal;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSky(sky, c, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sky.sky[0]);
    grad.addColorStop(0.45, sky.sky[1]);
    grad.addColorStop(0.72, sky.sky[2]);
    grad.addColorStop(0.92, sky.sky[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Stars linger while the sun is low.
    if (sky.sun < 0.2) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 110; i++) {
        const x = hash2(i, 7) * W, y = hash2(i, 13) * H * 0.42;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.3 + i));
        ctx.globalAlpha = (0.2 - sky.sun) * 3.2 * tw;
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    // Sun disc + glow, fixed to the east so dawn sorties fly into the light.
    const sunDir = norm([0.82, sky.sun, 0.35]);
    const proj = makeProjector(c);
    const sp = proj.project([c.pos[0] + sunDir[0] * 9000, c.pos[1] + sunDir[1] * 9000, c.pos[2] + sunDir[2] * 9000]);
    if (sp) {
      const glow = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], H * 0.55);
      glow.addColorStop(0, css(hexRgb(sky.glow), 0.85));
      glow.addColorStop(0.18, css(hexRgb(sky.glow), 0.35));
      glow.addColorStop(1, css(hexRgb(sky.glow), 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], H * 0.035, 0, Math.PI * 2);
      ctx.fillStyle = '#fff7e0';
      ctx.fill();
    }
  }

  function terrainColor(h, slope, x, z, sky, dist, time) {
    const fogC = hexRgb(sky.sky[3]);
    let c;
    if (h < 1.8) {
      // Salt sea: two-tone swell with sun sparkle.
      const sparkle = 0.5 + 0.5 * Math.sin(x * 0.0038 + z * 0.0027 + time * 0.7) * Math.sin(z * 0.0044 - time * 0.5);
      c = mix(hexRgb(sky.sea[0]), hexRgb(sky.sea[1]), 0.42 + sparkle * 0.22);
      if (sparkle > 0.93) c = mix(c, hexRgb(sky.glow), 0.4);
    } else if (h < 4.2) c = mix([226, 205, 150], [150, 160, 110], (h - 1.8) / 2.4);                       // coral sand
    else if (h < 70) c = mix([66, 128, 78], [52, 112, 70], hash2(x >> 8, z >> 8)); // palm green
    else if (h < 190) c = mix([96, 128, 74], [122, 106, 72], (h - 70) / 120);      // scrub to rock
    else if (h < 380) c = mix([110, 96, 88], [86, 76, 80], hash2(x >> 7, z >> 7));  // volcanic rock
    else c = mix([74, 66, 76], [196, 188, 196], clamp((h - 380) / 320, 0, 1));      // ash cap
    const lightK = clamp(1.12 - slope * 1.5, 0.55, 1.15);
    c = shade(c, lightK);
    const fogT = clamp(dist / 9500, 0, 1) * (0.35 + sky.fog * 2.4);
    return css(mix(c, fogC, clamp(fogT, 0, 0.92)));
  }

  function drawTerrain(sky, c, proj, time) {
    const step = 145, range = 6800;
    const ox = Math.round(c.pos[0] / step) * step;
    const oz = Math.round(c.pos[2] / step) * step;
    const n = Math.floor(range / step);
    const heights = new Float32Array((2 * n + 1) * (2 * n + 1));
    for (let j = -n; j <= n; j++) {
      for (let i = -n; i <= n; i++) {
        heights[(j + n) * (2 * n + 1) + (i + n)] = terrainHeight(ox + i * step, oz + j * step);
      }
    }
    const quads = [];
    for (let j = -n; j < n; j++) {
      for (let i = -n; i < n; i++) {
        const x = ox + i * step, z = oz + j * step;
        const h00 = heights[(j + n) * (2 * n + 1) + (i + n)];
        const h10 = heights[(j + n) * (2 * n + 1) + (i + n + 1)];
        const h01 = heights[(j + n + 1) * (2 * n + 1) + (i + n)];
        const h11 = heights[(j + n + 1) * (2 * n + 1) + (i + n + 1)];
        const cxp = x + step / 2, czp = z + step / 2;
        const dist = Math.hypot(cxp - c.pos[0], czp - c.pos[2]);
        if (dist > range) continue;
        const toCamZ = dot([cxp - c.pos[0], (h00 + h11) / 2 - c.pos[1], czp - c.pos[2]], c.fwd);
        if (toCamZ < -step) continue;
        quads.push({ x, z, h00, h10, h01, h11, dist, depth: toCamZ });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const pts = [
        proj.toCam([q.x, q.h00, q.z]),
        proj.toCam([q.x + step, q.h10, q.z]),
        proj.toCam([q.x + step, q.h11, q.z + step]),
        proj.toCam([q.x, q.h01, q.z + step]),
      ];
      const hAvg = (q.h00 + q.h10 + q.h01 + q.h11) / 4;
      const slope = (Math.abs(q.h10 - q.h00) + Math.abs(q.h01 - q.h00)) / step;
      drawPolyCam(proj, pts, terrainColor(hAvg, slope, q.x, q.z, sky, q.dist, time));
    }
  }

  function drawStrip(strip, sky, proj, isDest, time) {
    const s = Math.sin(strip.hdg), co = Math.cos(strip.hdg);
    const pt = (along, across, up) => proj.toCam([
      strip.x + s * along + co * across,
      strip.alt + (up || 0),
      strip.z + co * along - s * across,
    ]);
    const L = strip.len / 2, Wd = strip.width / 2;
    drawPolyCam(proj, [pt(-L, -Wd), pt(L, -Wd), pt(L, Wd), pt(-L, Wd)], '#8d8578');
    drawPolyCam(proj, [pt(-L, -Wd * 0.82), pt(L, -Wd * 0.82), pt(L, Wd * 0.82), pt(-L, Wd * 0.82)], '#6f6a5e');
    // Threshold bars and centreline dashes.
    for (const end of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        drawPolyCam(proj, [
          pt(end * (L - 26), i * 6 - 1.6, 0.2), pt(end * (L - 4), i * 6 - 1.6, 0.2),
          pt(end * (L - 4), i * 6 + 1.6, 0.2), pt(end * (L - 26), i * 6 + 1.6, 0.2),
        ], '#f5efe0');
      }
    }
    for (let a = -L + 60; a < L - 40; a += 64) {
      drawPolyCam(proj, [pt(a, -1.1, 0.2), pt(a + 30, -1.1, 0.2), pt(a + 30, 1.1, 0.2), pt(a, 1.1, 0.2)], 'rgba(245,239,224,0.85)');
    }
    // Edge lights: amber, pulsing on the destination so dusk arrivals can find home.
    for (let a = -L; a <= L; a += 64) {
      for (const side of [-1, 1]) {
        const p = proj.project([
          strip.x + s * a + co * side * (Wd + 3), strip.alt + 1.2,
          strip.z + co * a - s * side * (Wd + 3),
        ]);
        if (!p) continue;
        const r = clamp(2600 / p[2], 1.2, 5);
        const pulse = isDest ? 0.65 + 0.35 * Math.sin(time * 4 + a * 0.05) : 0.8;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,190,80,' + pulse + ')';
        ctx.fill();
      }
    }
    // Name board beside the threshold.
    const label = proj.project([strip.x + co * (Wd + 46), strip.alt + 16, strip.z - s * (Wd + 46)]);
    if (label && label[2] < 5200) {
      ctx.font = '700 ' + clamp(15000 / label[2], 10, 26) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,16,24,0.55)';
      const w = ctx.measureText(strip.island.toUpperCase()).width + 16;
      ctx.fillRect(label[0] - w / 2, label[1] - 15, w, 24);
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(strip.island.toUpperCase(), label[0], label[1] + 2);
    }
  }

  function drawRing(ring, proj, isNext, time) {
    const right = [Math.cos(ring.hdg), 0, -Math.sin(ring.hdg)];
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const p = proj.project([
        ring.x + right[0] * Math.cos(a) * ring.r,
        ring.alt + Math.sin(a) * ring.r,
        ring.z + right[2] * Math.cos(a) * ring.r,
      ]);
      if (!p) return;
      pts.push(p);
    }
    const dist = pts[0][2];
    const width = clamp(1500 / dist, 2, 15);
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
    const colour = ring.hit ? '110,231,160' : isNext ? '255,190,60' : '94,209,220';
    // Halo, body, hot core — a ring you can read at thumbnail size.
    for (const [w, alpha] of [[width * 3.2, 0.16 * pulse], [width * 1.7, 0.45 * pulse], [width, 0.98]]) {
      ctx.beginPath();
      pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(' + colour + ',' + alpha + ')';
      ctx.lineWidth = w;
      ctx.stroke();
    }
    // Chevrons on the next ring point the way through.
    if (isNext) {
      const c = proj.project([ring.x, ring.alt, ring.z]);
      if (c) {
        const r = clamp(22000 / dist, 12, 64);
        ctx.fillStyle = 'rgba(255,220,130,0.95)';
        ctx.beginPath();
        ctx.moveTo(c[0], c[1] - r * 0.5);
        ctx.lineTo(c[0] + r * 0.42, c[1] + r * 0.34);
        ctx.lineTo(c[0] - r * 0.42, c[1] + r * 0.34);
        ctx.closePath();
        ctx.fill();
      }
      // Light pillar so the objective reads over a whole island.
      const top = proj.project([ring.x, ring.alt + 420, ring.z]);
      const bot = proj.project([ring.x, Math.max(0, ring.alt - ring.r), ring.z]);
      if (top && bot) {
        const grad = ctx.createLinearGradient(0, top[1], 0, bot[1]);
        grad.addColorStop(0, 'rgba(255,190,60,0)');
        grad.addColorStop(1, 'rgba(255,190,60,0.30)');
        ctx.fillStyle = grad;
        const w = clamp(9000 / dist, 3, 26);
        ctx.fillRect(bot[0] - w / 2, top[1], w, bot[1] - top[1]);
      }
    }
  }

  function drawScenery(scenery, sky, c, proj, time) {
    const items = [];
    for (const h of scenery.houses) items.push({ kind: 'house', o: h, d: Math.hypot(h.x - c.pos[0], h.z - c.pos[2]) });
    for (const b of scenery.boats) items.push({ kind: 'boat', o: b, d: Math.hypot(b.x - c.pos[0], b.z - c.pos[2]) });
    for (const p of scenery.palms) items.push({ kind: 'palm', o: p, d: Math.hypot(p.x - c.pos[0], p.z - c.pos[2]) });
    for (const isl of ISLANDS) if (isl.light) items.push({ kind: 'light', o: isl, d: Math.hypot(isl.x - c.pos[0], isl.z - c.pos[2]) });
    items.sort((a, b) => b.d - a.d);
    for (const item of items) {
      if (item.d > 6500) continue;
      if (item.kind === 'house') drawHouse(item.o, proj, sky);
      else if (item.kind === 'boat') drawBoat(item.o, proj, time);
      else if (item.kind === 'palm' && item.d < 2600) drawPalm(item.o, proj);
      else if (item.kind === 'light') drawLighthouse(item.o, proj, sky, time);
    }
    // Ash plume over the great caldera, drifting with the trade wind.
    const ash = ISLANDS[2];
    for (let i = 0; i < 16; i++) {
      const t = (time * 0.03 + i / 16) % 1;
      const p = proj.project([
        ash.x + t * 1500 + Math.sin(i * 7) * 60,
        ash.h * 1.62 + t * 620,
        ash.z - t * 500,
      ]);
      if (!p) continue;
      const r = (26 + t * 190) * proj.focal / p[2];
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(2, r), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210,200,205,' + (0.20 * (1 - t)) + ')';
      ctx.fill();
    }
    // Clouds as soft billboard clusters, thinned or thickened by the sky.
    const clouds = scenery.clouds
      .map((cl) => ({ cl, d: Math.hypot(cl.x - c.pos[0], cl.z - c.pos[2]) }))
      .sort((a, b) => b.d - a.d);
    for (const { cl, d } of clouds) {
      if (d > 13000 || hash2(cl.seed, 3) > sky.cloud + 0.25) continue;
      const p = proj.project([cl.x, cl.alt, cl.z]);
      if (!p) continue;
      const s = cl.scale * proj.focal / p[2];
      if (s < 4) continue;
      const base = sky.rain ? 'rgba(96,110,124,' : 'rgba(255,244,230,';
      for (let i = 0; i < 6; i++) {
        const ox = (hash2(cl.seed, i) - 0.5) * s * 1.7;
        const oy = (hash2(cl.seed, i + 9) - 0.5) * s * 0.34;
        const r = s * (0.32 + hash2(cl.seed, i + 20) * 0.4);
        ctx.beginPath();
        ctx.ellipse(p[0] + ox, p[1] + oy, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fillStyle = base + (0.16 + sky.cloud * 0.22) + ')';
        ctx.fill();
      }
    }
  }

  function drawHouse(h, proj, sky) {
    const w = 13, d = 10, hh = 7;
    const cs = Math.cos(h.rot), sn = Math.sin(h.rot);
    const corner = (lx, ly, lz) => proj.toCam([h.x + lx * cs - lz * sn, h.alt + ly, h.z + lx * sn + lz * cs]);
    const wall = h.hue > 0.6 ? '#e8dcc4' : h.hue > 0.3 ? '#d9b48c' : '#c9d4d8';
    drawPolyCam(proj, [corner(-w / 2, 0, d / 2), corner(w / 2, 0, d / 2), corner(w / 2, hh, d / 2), corner(-w / 2, hh, d / 2)], wall);
    drawPolyCam(proj, [corner(w / 2, 0, d / 2), corner(w / 2, 0, -d / 2), corner(w / 2, hh, -d / 2), corner(w / 2, hh, d / 2)], shade(hexRgb(wall), 0.78) && css(shade(hexRgb(wall), 0.78)));
    drawPolyCam(proj, [corner(-w / 2 - 1.5, hh, d / 2 + 1.5), corner(w / 2 + 1.5, hh, d / 2 + 1.5), corner(0, hh + 4.5, 0)], '#a34a38');
    drawPolyCam(proj, [corner(w / 2 + 1.5, hh, d / 2 + 1.5), corner(w / 2 + 1.5, hh, -d / 2 - 1.5), corner(0, hh + 4.5, 0)], '#8c3d2f');
    // Lit windows sell the dawn village from altitude.
    const win = proj.project([h.x, h.alt + 3.5, h.z]);
    if (win && win[2] < 4200) {
      ctx.fillStyle = 'rgba(255,205,110,0.95)';
      const s = clamp(3200 / win[2], 1.2, 4.5);
      ctx.fillRect(win[0] - s, win[1] - s / 2, s * 2, s);
    }
  }

  function drawBoat(b, proj, time) {
    const s = Math.sin(b.hdg), co = Math.cos(b.hdg);
    const pt = (along, across, up) => proj.toCam([b.x + s * along + co * across, up, b.z + co * along - s * across]);
    drawPolyCam(proj, [pt(-16, -4, 1), pt(18, 0, 2), pt(-16, 4, 1)], '#5a3d2b');
    if (b.sail) {
      drawPolyCam(proj, [pt(0, 0, 3), pt(0, 0, 26), pt(-13, 0, 4)], 'rgba(246,240,226,0.96)');
      drawPolyCam(proj, [pt(1, 0, 3), pt(1, 0, 22), pt(13, 0, 4)], 'rgba(232,220,196,0.92)');
    }
    const wake = proj.project([b.x - s * 34, 0.6, b.z - co * 34]);
    if (wake) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(wake[0], wake[1], clamp(16000 / wake[2], 3, 40), clamp(3000 / wake[2], 1, 7), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPalm(p, proj) {
    const top = proj.project([p.x + p.lean * 9, p.alt + 13 * p.size, p.z]);
    const base = proj.project([p.x, p.alt, p.z]);
    if (!top || !base) return;
    ctx.strokeStyle = 'rgba(92,66,44,0.95)';
    ctx.lineWidth = clamp(1400 / base[2], 1, 4);
    ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(46,116,66,0.95)';
    const r = clamp(5200 / base[2], 3, 26) * p.size;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + p.lean;
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.quadraticCurveTo(top[0] + Math.cos(a) * r, top[1] + Math.sin(a) * r * 0.4 - r * 0.35,
        top[0] + Math.cos(a) * r * 1.25, top[1] + Math.sin(a) * r * 0.5 + r * 0.28);
      ctx.stroke();
    }
  }

  function drawLighthouse(isl, proj, sky, time) {
    const x = isl.x + isl.r * 0.78, z = isl.z - isl.r * 0.35;
    const baseAlt = Math.max(4, terrainHeight(x, z));
    const hgt = 58;
    const seg = (y0, y1, r0, r1, colour) => {
      const a = proj.project([x - r0, baseAlt + y0, z]);
      const b = proj.project([x + r0, baseAlt + y0, z]);
      const cc = proj.project([x + r1, baseAlt + y1, z]);
      const d = proj.project([x - r1, baseAlt + y1, z]);
      if (!a || !b || !cc || !d) return;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cc[0], cc[1]); ctx.lineTo(d[0], d[1]);
      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.fill();
    };
    seg(0, hgt * 0.34, 7, 5.8, '#e8e2d4');
    seg(hgt * 0.34, hgt * 0.62, 5.8, 4.8, '#b3402e');
    seg(hgt * 0.62, hgt * 0.9, 4.8, 4, '#e8e2d4');
    seg(hgt * 0.9, hgt, 4.6, 3.2, '#2c3440');
    const lamp = proj.project([x, baseAlt + hgt + 3, z]);
    if (lamp) {
      const sweep = time * 0.55 + isl.x;
      const beamEnd = proj.project([x + Math.cos(sweep) * 900, baseAlt + hgt - 30, z + Math.sin(sweep) * 900]);
      if (beamEnd && sky.sun < 0.35) {
        ctx.beginPath();
        ctx.moveTo(lamp[0], lamp[1]);
        ctx.lineTo(beamEnd[0], beamEnd[1] - 14);
        ctx.lineTo(beamEnd[0], beamEnd[1] + 14);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,230,160,0.13)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(lamp[0], lamp[1], clamp(5200 / lamp[2], 2, 8), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a8';
      ctx.fill();
    }
  }

  // --- the mailplane herself: shaded low-poly faces, paint + trim per plane ---
  function planeFaces(plane, gearDown, flaps, propAngle) {
    const paint = hexRgb(plane.paint), trim = hexRgb(plane.trim);
    const faces = [];
    const quad = (pts, colour, k) => faces.push({ pts, colour: shade(colour, k || 1) });
    // Fuselage: tapered octagonal sections, tail to nose.
    const sections = [
      { z: -5.4, r: 0.32, y: 0.55 }, { z: -3.6, r: 0.72, y: 0.38 }, { z: -1.2, r: 1.02, y: 0.22 },
      { z: 1.2, r: 1.08, y: 0.18 }, { z: 3.2, r: 0.94, y: 0.12 }, { z: 4.7, r: 0.72, y: 0.05 },
      { z: 5.5, r: 0.42, y: 0 },
    ];
    const ringPt = (sec, i) => {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8;
      return [Math.cos(a) * sec.r, sec.y + Math.sin(a) * sec.r * 0.92, sec.z];
    };
    for (let sIdx = 0; sIdx < sections.length - 1; sIdx++) {
      for (let i = 0; i < 8; i++) {
        const a = ringPt(sections[sIdx], i), b = ringPt(sections[sIdx], i + 1);
        const cc = ringPt(sections[sIdx + 1], i + 1), d = ringPt(sections[sIdx + 1], i);
        const topness = Math.sin(i / 8 * Math.PI * 2 + Math.PI / 8);
        const stripe = (i === 1 || i === 5) && sIdx > 0; // cheatline along the flank
        quad([a, b, cc, d], stripe ? trim : paint, 0.72 + Math.max(0, topness) * 0.38);
      }
    }
    // Main wing with dihedral, trim tips; flap surfaces droop when flaps are set.
    const wing = (side) => {
      const droop = flaps ? -0.34 : 0;
      const root = [side * 0.7, 0.78, 1.55], rootT = [side * 0.7, 0.78, -0.75];
      const tip = [side * 7.6, 1.55, 0.95], tipT = [side * 7.6, 1.55 + droop, -0.45];
      const mid = [side * 5.4, 1.28, 1.18], midT = [side * 5.4, 1.28 + droop, -0.58];
      quad([root, mid, midT, rootT], paint, 1.08);
      quad([mid, tip, tipT, midT], trim, 1.08);
      quad([rootT, midT, [side * 5.4, 1.05, -0.58], [side * 0.7, 0.55, -0.75]], shade(paint, 0.62), 1);
      quad([midT, tipT, [side * 7.6, 1.32 + droop, -0.45], [side * 5.4, 1.05, -0.58]], shade(trim, 0.62), 1);
    };
    wing(1); wing(-1);
    // Tailplane and fin with rudder stripe.
    for (const side of [1, -1]) {
      quad([[side * 0.25, 0.72, -4.3], [side * 2.9, 0.95, -4.75], [side * 2.9, 0.95, -5.85], [side * 0.25, 0.72, -5.7]], paint, 1.05);
    }
    quad([[0, 0.7, -4.15], [0, 2.75, -5.15], [0, 2.75, -5.95], [0, 0.7, -5.85]], trim, 0.95);
    quad([[0.06, 0.7, -4.15], [0.06, 2.75, -5.15], [0.06, 2.75, -5.95], [0.06, 0.7, -5.85]], shade(trim, 0.8), 1);
    // Canopy glass and mail pod slung under the belly.
    quad([[-0.52, 0.95, 2.5], [0.52, 0.95, 2.5], [0.44, 1.5, 1.15], [-0.44, 1.5, 1.15]], [38, 62, 84], 1.25);
    quad([[-0.44, 1.5, 1.15], [0.44, 1.5, 1.15], [0.4, 1.42, -0.15], [-0.4, 1.42, -0.15]], [52, 84, 110], 1.3);
    quad([[-0.55, -0.95, 1.9], [0.55, -0.95, 1.9], [0.48, -1.35, 0.2], [-0.48, -1.35, 0.2]], trim, 0.8);
    quad([[-0.48, -1.35, 0.2], [0.48, -1.35, 0.2], [0.4, -0.9, -1.7], [-0.4, -0.9, -1.7]], shade(trim, 0.7), 1);
    // Gear legs and fat coral tyres.
    if (gearDown) {
      for (const side of [1, -1]) {
        quad([[side * 1.15, -0.6, 1.7], [side * 1.35, -0.6, 1.7], [side * 1.75, -2.0, 1.85], [side * 1.55, -2.0, 1.85]], [52, 56, 62], 1);
        quad([[side * 1.45, -2.55, 1.35], [side * 1.95, -2.55, 1.35], [side * 1.95, -1.65, 2.35], [side * 1.45, -1.65, 2.35]], [26, 28, 32], 1);
      }
      quad([[-0.16, -2.35, -5.2], [0.16, -2.35, -5.2], [0.16, -1.7, -4.7], [-0.16, -1.7, -4.7]], [26, 28, 32], 1);
    }
    return { faces, propAngle };
  }

  function drawPlaneModel(f, proj, c) {
    const basis = planeBasis(f);
    const origin = [f.x, f.alt, f.z];
    const toWorld = (p) => [
      origin[0] + basis.right[0] * p[0] + basis.up[1] * 0 + basis.up[0] * p[1] + basis.fwd[0] * p[2],
      origin[1] + basis.right[1] * p[0] + basis.up[1] * p[1] + basis.fwd[1] * p[2],
      origin[2] + basis.right[2] * p[0] + basis.up[2] * p[1] + basis.fwd[2] * p[2],
    ];
    const { faces } = planeFaces(f.plane, f.gear, f.flaps, f.propAngle);
    const drawn = [];
    for (const face of faces) {
      const camPts = face.pts.map((p) => proj.toCam(toWorld(p)));
      const depth = camPts.reduce((sum, p) => sum + p[2], 0) / camPts.length;
      drawn.push({ camPts, depth, colour: face.colour });
    }
    drawn.sort((a, b) => b.depth - a.depth);
    for (const d of drawn) drawPolyCam(proj, d.camPts, css(d.colour));
    // Prop disc + two blurred blades at the nose.
    const nose = proj.project(toWorld([0, 0, 5.75]));
    if (nose) {
      const r = 1.85 * proj.focal / nose[2];
      ctx.beginPath();
      ctx.ellipse(nose[0], nose[1], r * 0.92, r, -f.bank * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30,34,40,' + (0.10 + f.throttle * 0.16) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,34,40,0.35)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      for (let i = 0; i < 2; i++) {
        const a = f.propAngle + i * Math.PI;
        ctx.beginPath();
        ctx.moveTo(nose[0] - Math.cos(a) * r * 0.9, nose[1] - Math.sin(a) * r * 0.9);
        ctx.lineTo(nose[0] + Math.cos(a) * r * 0.9, nose[1] + Math.sin(a) * r * 0.9);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(nose[0], nose[1], Math.max(1.5, r * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = css(hexRgb(f.plane.trim));
      ctx.fill();
    }
    // Wingtip nav lights.
    for (const [side, colour] of [[1, '80,255,140'], [-1, '255,90,90']]) {
      const tip = proj.project(toWorld([side * 7.6, 1.55, 0.4]));
      if (!tip) continue;
      ctx.beginPath();
      ctx.arc(tip[0], tip[1], clamp(1600 / tip[2], 1.5, 5), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + colour + ',0.95)';
      ctx.fill();
    }
  }

  // Hangar portrait: the same model on a turntable, big enough to judge the paint.
  function drawPlanePortrait(plane, cx, cy, scale, time) {
    const fake = {
      plane, x: 0, z: 0, alt: 0, hdg: 2.35 + Math.sin(time * 0.35) * 0.35,
      pitch: 0.06, bank: Math.sin(time * 0.5) * 0.1, gear: true, flaps: false,
      throttle: 0.25, propAngle: time * 9,
    };
    const basis = planeBasis(fake);
    const toScreen = (p) => {
      const w = [
        basis.right[0] * p[0] + basis.up[0] * p[1] + basis.fwd[0] * p[2],
        basis.right[1] * p[0] + basis.up[1] * p[1] + basis.fwd[1] * p[2],
        basis.right[2] * p[0] + basis.up[2] * p[1] + basis.fwd[2] * p[2],
      ];
      const camZ = 34 - w[2] * 0.55 + w[0] * 0.2;
      return [cx + w[0] * scale * 34 / camZ, cy - w[1] * scale * 34 / camZ, camZ];
    };
    const { faces } = planeFaces(plane, true, false, fake.propAngle);
    const drawn = faces.map((face) => {
      const pts = face.pts.map(toScreen);
      return { pts, depth: pts.reduce((s, p) => s + p[2], 0) / pts.length, colour: face.colour };
    }).sort((a, b) => b.depth - a.depth);
    // Soft shadow ellipse under the airframe.
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 3.4, scale * 8.6, scale * 1.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8,12,20,0.35)';
    ctx.fill();
    for (const d of drawn) {
      ctx.beginPath();
      d.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.closePath();
      ctx.fillStyle = css(d.colour);
      ctx.fill();
    }
    const nose = toScreen([0, 0, 5.75]);
    const r = scale * 1.8;
    ctx.beginPath();
    ctx.ellipse(nose[0], nose[1], r * 0.5, r, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,34,40,0.16)';
    ctx.fill();
  }

  function drawRain(time, speed) {
    ctx.strokeStyle = 'rgba(200,220,235,0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (hash2(i, 31) * W + time * 260) % W;
      const y = (hash2(i, 47) * H + time * (700 + speed * 6)) % H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }

  function draw(state) {
    const { flight: f, sky, scenery, rings, nextRing, time } = state;
    const c = cameraFor(state);
    const proj = makeProjector(c, state.shiftX);
    // Stall buffet shakes the whole frame, briefly and honestly.
    if (f.shake > 0.03 && !state.frozen) {
      ctx.save();
      ctx.translate((Math.random() - 0.5) * f.shake * 7, (Math.random() - 0.5) * f.shake * 7);
    }
    drawSky(sky, c, time);
    drawTerrain(sky, c, proj, time);
    for (const isl of ISLANDS) {
      const strip = stripOf(isl);
      const d = Math.hypot(strip.x - c.pos[0], strip.z - c.pos[2]);
      if (d < 8000) drawStrip(strip, sky, proj, state.destStrip && strip.island === state.destStrip.island, time);
    }
    drawScenery(scenery, sky, c, proj, time);
    // Rings far to near so the next one burns brightest on top.
    const ringOrder = rings.map((r, i) => ({ r, i, d: Math.hypot(r.x - c.pos[0], r.z - c.pos[2]) }))
      .sort((a, b) => b.d - a.d);
    for (const { r, i } of ringOrder) drawRing(r, proj, i === nextRing, time);
    if (state.camMode !== 'cockpit') drawPlaneModel(f, proj, c);
    if (sky.rain && state.camMode !== 'tower') drawRain(time, f.speed);
    if (f.shake > 0.03 && !state.frozen) ctx.restore();
    return { proj, cam: c };
  }

  return {
    draw, drawPlanePortrait, resize,
    get width() { return W; },
    get height() { return H; },
    ctx,
    resetCamera() { cam.init = false; },
  };
}
