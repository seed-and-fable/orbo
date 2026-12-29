// Checks a mod folder or jar against the parts of Hytale's terms a tool can check. See TERMS.md.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { hytaleInstall, projectPin, target } from './env.mjs';
import { withZip } from './zip.mjs';

const SKIP = new Set(['.git', '.gradle', '.idea', 'build', 'node_modules', 'run', 'out', '.orbo']);
const DECOMPILERS = /\b(vineflower|fernflower|procyon|jd-cli|jadx|krakatau|cfr)\b/i;

const crc32 = zlib.crc32 || ((buf) => {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
});

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.isSymbolicLink() || SKIP.has(f.name)) continue;
    const full = path.join(dir, f.name);
    if (f.isDirectory()) walk(full, out); else if (f.isFile()) out.push(full);
  }
  return out;
}

// The zip directory already lists a size and checksum for every game file, so copies can be spotted without unpacking anything.
function gameFingerprints(opts) {
  const install = hytaleInstall({ patchline: target(opts).patchline });
  if (!install.found) return null;
  const add = (map, zip) => { for (const e of zip.entries.values()) if (e.size > 64) map.set(`${e.size}:${e.crc}`, e.name); return map; };
  const map = withZip(install.assetsZip, (zip) => add(new Map(), zip));
  return fs.existsSync(install.serverJar) ? withZip(install.serverJar, (zip) => add(map, zip)) : map;
}

export function checkTerms(where, opts = {}) {
  const full = path.resolve(where || projectPin(opts.cwd).root || opts.cwd || process.cwd());
  if (!fs.existsSync(full)) return { target: full, problems: [{ rule: 'input', message: 'That file or folder does not exist' }], notes: [], checked: 0 };
  const game = gameFingerprints(opts);
  const problems = [], notes = [];
  let checked = 0;
  if (!game) notes.push('Hytale was not found on this computer, so copies of game files could not be checked');
  const compare = (name, size, crc) => {
    checked++;
    const match = game?.get(`${size}:${crc}`);
    if (match) problems.push({ rule: 'EULA 3.2(a) and 3.3', file: name, message: `Identical to the game file ${match}. Refer to it by name instead of shipping a copy` });
  };
  if (fs.statSync(full).isFile()) {
    withZip(full, (zip) => {
      let engine = 0;
      for (const e of zip.entries.values()) {
        if (e.name.startsWith('com/hypixel/')) engine++; else compare(e.name, e.size, e.crc);
      }
      if (engine) problems.push({ rule: 'EULA 3.2(a) and 3.3', file: path.basename(full), message: `Contains ${engine} files from the Hytale server. Declare the server as compileOnly` });
    });
  } else {
    for (const file of walk(full)) {
      const name = path.relative(full, file).split(path.sep).join('/');
      if (/(^|\/)(hytale-shared-source|HytaleServer\.jar|Assets\.zip)$/.test(name) || /(^|\/)hytale-shared-source\//.test(name)) {
        problems.push({ rule: 'EULA 3.3', file: name, message: 'Game file inside the mod folder. Move it out so it cannot be committed or shipped' });
        continue;
      }
      if (/(^|\/)(build\.gradle(\.kts)?|settings\.gradle(\.kts)?|pom\.xml|libs\.versions\.toml|gradle\.properties)$/.test(name)) {
        const text = fs.readFileSync(file, 'utf8');
        const hit = DECOMPILERS.exec(text);
        if (hit) problems.push({ rule: 'EULA 4.1(a)', file: name, message: `Uses the decompiler ${hit[1]}` });
        if (/hytale-tools/.test(text)) notes.push(`${name} uses hytale-tools. It decompiles engine versions older than 0.8.0-pre.3, so keep the pin at 0.8.0 or later`);
      }
      const size = fs.statSync(file).size;
      if (size > 64 && size < 256 * 1024 * 1024) compare(name, size, crc32(fs.readFileSync(file)) >>> 0);
    }
  }
  return { target: full, checked, problems, notes };
}

export const formatTerms = (r) => [r.problems.length ? `${r.problems.length} problem${r.problems.length === 1 ? '' : 's'} in ${r.target}` : `No problems found in ${r.target} (${r.checked} files compared)`,
  ...r.problems.map((p) => `  ${p.file ? `${p.file}: ` : ''}${p.message}  [${p.rule}]`), ...r.notes.map((n) => `  Note: ${n}`)].join('\n');
