// SALTFIRE POST — dawn mail over a volcanic archipelago (14 sorties, 7 mailplanes,
// 5 skies). Entry program: Node 22, standard library only, plain JS syntax.
// Copies game/ and screenshots/ from beside this file to /output (or MAKEFUN_OUTPUT_DIR
// outside the grader) and writes /output/dossier.json with buildDossier from the vendored
// make.fun library, exactly as the starter does. Directories are created 0755 under an
// explicit umask so the sealed scorer can read them; only output files are chmodded 0644.
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

process.umask(0o022);

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(from, to) {
  mkdirSync(to, { recursive: true, mode: 0o755 });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dst);
    } else if (entry.isFile()) {
      writeFileSync(dst, readFileSync(src));
      chmodSync(dst, 0o644);
    }
  }
}

mkdirSync(out, { recursive: true, mode: 0o755 });
copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  mkdirSync(join(out, 'screenshots'), { recursive: true, mode: 0o755 });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  chmodSync(join(out, 'dossier.json'), 0o644);
  console.log('dossier.json written (' + dossier.length + ' bytes)');
} catch (err) {
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}
