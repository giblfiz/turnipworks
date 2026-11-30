// three.js is served from this site (2026-11-29; engine/client/index.html "THREE.JS IS SERVED FROM HERE"): the game's
// import map sends 'three' and every addon the game imports to client/vendor/three-0.170.0/, so no module of the game
// comes from another site (in-app browsers that could not fetch cdn.jsdelivr.net could not play at all). This fails when:
//   - the game (client, core, the deployed tuner's js/ it imports, their vendor libraries) imports a three addon by a bare
//     name that has no exact local entry in the map (it would fall through to the CDN prefix): vendor it and add it;
//   - a mapped file, or a file a vendored addon imports by a relative path, is missing;
//   - the vendored three.module.js is not byte for byte the npm package three@0.170.0.
//   node engine/test/threemap.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const ENGINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), REPO = path.dirname(ENGINE), CLIENT = path.join(ENGINE, 'client');
const html = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8');
const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
let pass = 0; const fails = [];
const check = (ok, what) => { if (ok) pass++; else fails.push(what); };
// every module file the game page can load
const walk = (dir, out = []) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!['node_modules', 'test', 'lab', 'ringlab-shots'].includes(e.name)) walk(p, out); } else if (/\.m?js$/.test(e.name)) out.push(p); } return out; };
const files = [...walk(CLIENT), ...walk(path.join(ENGINE, 'core')), ...walk(path.join(REPO, 'tools', 'spawn-tuner', 'js'))].filter((f) => !f.includes(`${path.sep}three-0.170.0${path.sep}`));
const RX = /(?:^\s*(?:import|export)\b[^'";]*?\bfrom\s*|^\s*import\s*|\bimport\(\s*)['"]((?:three\/addons|three\/examples\/jsm)\/[^'"\n]+)['"]/gm;
const used = new Map();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(RX)) used.set(m[1], path.relative(REPO, f));
check(used.size > 0, 'found the game\'s three addon imports');
for (const [spec, where] of used) check(map[spec] && map[spec].startsWith('./vendor/three-0.170.0/'), `${spec} (imported by ${where}) has no local entry in the import map: vendor it from three@0.170.0 and add it`);
check(map.three === './vendor/three-0.170.0/build/three.module.js', "'three' maps to the vendored build");
// every local target exists, and so does every file a vendored file imports by a relative path
const RELX = /^\s*(?:import\s*['"]([^'"\n]+)['"]|(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"\n]+)['"])/gm;
const todo = Object.values(map).filter((v) => v.startsWith('./vendor/')).map((v) => path.join(CLIENT, v)), seen = new Set();
while (todo.length) {
  const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
  if (!fs.existsSync(f)) { check(false, `missing ${path.relative(REPO, f)}`); continue; } pass++;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(RELX)) { const s = m[1] || m[2]; if (s.startsWith('.')) todo.push(path.resolve(path.dirname(f), s)); else check(s === 'three', `${path.relative(REPO, f)} imports '${s}'`); }
}
const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(CLIENT, 'vendor/three-0.170.0/build/three.module.js'))).digest('hex');
check(sha === 'ce1fa418de16a19495a9f72495580e3015d7745c296d3ce0485897f902ddedfb', `three.module.js is npm three@0.170.0 (sha256 ${sha.slice(0, 12)})`);
check(fs.existsSync(path.join(CLIENT, 'vendor/three-0.170.0/LICENSE')), 'three.js licence beside it');
console.log(fails.length ? `three import map: FAILED ${fails.length}\n  ${fails.join('\n  ')}` : `three import map: ${pass}/${pass} passed (${used.size} addons, ${seen.size} vendored files)`);
process.exit(fails.length ? 1 : 0);
