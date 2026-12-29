// Searches the game's Assets.zip and the current mod, live. No index or copy of game files is saved.
import fs from 'node:fs';
import path from 'node:path';
import { SetupError, projectPin, requireInstall, target } from './env.mjs';
import { distance } from './api.mjs';
import { withZip } from './zip.mjs';

const TEXT = /\.(json|particlesystem|particlespawner|lang|ui|blockymodel|blockyanim|bson)$/i;
const DATA = /\.(json|particlesystem|particlespawner)$/i;

export function describe(name) {
  const parts = name.split('/');
  const file = parts.pop();
  const side = parts[0];
  return { path: name, id: file.replace(/(\.prefab)?\.[^.]+$/, ''), file, side, type: parts.slice(1, 3).join('/') || side };
}

export function modResources(cwd = process.cwd()) {
  const root = projectPin(cwd).root;
  const dir = root && path.join(root, 'src', 'main', 'resources');
  if (!dir || !fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.relative(dir, path.join(f.parentPath ?? f.path, f.name)).split(path.sep).join('/'));
  return { dir, files };
}

// Runs fn over both sources: the mod first, then the game.
function sources(opts, fn) {
  const install = requireInstall({ patchline: target(opts).patchline });
  const mod = modResources(opts.cwd);
  return withZip(install.assetsZip, (zip) => fn([
    ...(mod ? [{ from: 'mod', names: mod.files, read: (n) => fs.readFileSync(path.join(mod.dir, n)) }] : []),
    { from: 'game', names: [...zip.entries.keys()].filter((n) => /^(Server|Common)\//.test(n)), read: (n) => zip.read(n) },
  ], install));
}

function score(q, a) {
  const id = a.id.toLowerCase(), full = a.path.toLowerCase();
  if (id === q) return 0;
  if (id.startsWith(q)) return 1;
  if (id.includes(q)) return 2;
  const words = q.split(/[\s_/]+/).filter(Boolean);
  if (words.every((w) => id.includes(w))) return 3;
  if (words.every((w) => full.includes(w))) return 4;
  return null;
}

export function find(query, opts = {}) {
  const q = query.trim().toLowerCase();
  const limit = opts.limit || 30;
  return sources(opts, (list) => {
    const hits = [];
    for (const s of list) for (const n of s.names) {
      const a = describe(n);
      if (opts.type && !`${a.side}/${a.type}`.toLowerCase().includes(opts.type.toLowerCase())) continue;
      const rank = score(q, a);
      if (rank !== null) hits.push({ ...a, from: s.from, rank });
    }
    hits.sort((a, b) => a.rank - b.rank || (a.from === b.from ? 0 : a.from === 'mod' ? -1 : 1) || a.id.length - b.id.length || a.path.localeCompare(b.path));
    return { query, total: hits.length, hits: hits.slice(0, limit) };
  });
}

function resolve(ref, list) {
  const clean = ref.trim().replaceAll('\\', '/');
  const all = list.flatMap((s) => s.names.map((n) => ({ ...describe(n), from: s.from, read: s.read })));
  const exact = all.filter((a) => a.path === clean);
  if (exact.length) return exact;
  const byId = all.filter((a) => a.id === clean);
  const server = byId.filter((a) => a.side === 'Server');
  if (byId.length) return server.length ? server : byId;
  const low = clean.toLowerCase();
  return all.filter((a) => a.path.toLowerCase() === low || a.id.toLowerCase() === low);
}

const parse = (buf) => { try { return JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, '')); } catch { return undefined; } };

export function show(ref, opts = {}) {
  return sources(opts, (list) => {
    const hits = resolve(ref, list);
    if (!hits.length) return { found: false, ref };
    const paths = [...new Set(hits.map((h) => h.path))];
    if (paths.length > 1) return { found: true, ambiguous: hits.map(({ path: p, from }) => ({ path: p, from })) };
    const hit = hits[0];
    if (!TEXT.test(hit.path)) return { found: true, path: hit.path, from: hit.from, binary: true, size: hit.read(hit.path).length };
    const text = hit.read(hit.path).toString('utf8').replace(/^\uFEFF/, '');
    const chain = [];
    let data = DATA.test(hit.path) ? parse(Buffer.from(text)) : undefined;
    for (let guard = 0; data && typeof data.Parent === 'string' && guard < 20; guard++) {
      const next = resolve(data.Parent, list).find((p) => p.type === hit.type) || resolve(data.Parent, list)[0];
      if (!next) { chain.push({ id: data.Parent, missing: true }); break; }
      if (chain.some((c) => c.path === next.path)) { chain.push({ id: data.Parent, loop: true }); break; }
      chain.push({ id: data.Parent, path: next.path, from: next.from });
      data = parse(next.read(next.path));
    }
    const max = opts.max || 16000;
    return { found: true, path: hit.path, from: hit.from, overrides: hits.length > 1, parents: chain, text: text.slice(0, max), cut: Math.max(0, text.length - max) };
  });
}

function* strings(value, at = '') {
  if (typeof value === 'string') yield [at, value];
  else if (Array.isArray(value)) for (let i = 0; i < value.length; i++) yield* strings(value[i], `${at}[${i}]`);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, at ? `${at}.${k}` : k);
}

export function refs(ref, opts = {}) {
  const limit = opts.limit || 40;
  const want = ref.trim().replaceAll('\\', '/').replace(/^Common\//, '');
  const needle = Buffer.from(JSON.stringify(want).slice(1, -1));
  return sources(opts, (list) => {
    const uses = [];
    let searched = 0;
    const unread = [];
    for (const s of list) for (const n of s.names) {
      if (!DATA.test(n) || n.startsWith('Server/Prefabs/')) continue;
      searched++;
      const buf = s.read(n);
      if (!buf.includes(needle)) continue;
      const data = parse(buf);
      if (data === undefined) { unread.push(n); continue; }
      const at = [...strings(data)].filter(([, v]) => v === want).map(([k]) => k);
      if (at.length) uses.push({ path: n, from: s.from, at });
    }
    return { ref: want, searched, total: uses.length, uses: uses.slice(0, limit), unread };
  });
}

export function near(ref, opts = {}) {
  const r = ref.toLowerCase();
  return sources(opts, (list) => [...new Set(list.flatMap((s) => s.names.filter((n) => n.startsWith('Server/')).map((n) => describe(n).id)))]
    .map((id) => ({ id, d: distance(r, id.toLowerCase()) })).filter((x) => x.d <= Math.max(2, r.length / 4))
    .sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.id));
}

export const formatFind = (r) => (r.total ? [`${r.total} match${r.total === 1 ? '' : 'es'} for "${r.query}"${r.total > r.hits.length ? `, showing ${r.hits.length}` : ''}`,
  ...r.hits.map((h) => `  ${h.id}  (${h.from}: ${h.path})`)].join('\n') : `NOT FOUND: no asset matches "${r.query}"`);

export function formatShow(r, suggestions = []) {
  if (!r.found) return `NOT FOUND: no asset is named "${r.ref}"${suggestions.length ? `\nClosest names: ${suggestions.join(', ')}` : ''}`;
  if (r.ambiguous) return `Several files share that name. Ask for one by path:\n${r.ambiguous.map((a) => `  ${a.path}  (${a.from})`).join('\n')}`;
  if (r.binary) return `${r.path} (${r.from}) is a binary file of ${r.size} bytes`;
  const parents = r.parents.map((p) => (p.missing ? `${p.id} (missing)` : p.loop ? `${p.id} (loops back)` : `${p.id} (${p.path})`));
  return [`${r.path} (${r.from}${r.overrides ? ', replaces the game file' : ''})`, ...(parents.length ? [`Inherits from: ${parents.join(' -> ')}`] : []), '', r.text,
    ...(r.cut ? [`... ${r.cut} more characters. Add --max to see more.`] : [])].join('\n');
}

export const formatRefs = (r) => [r.total ? `"${r.ref}" is used by ${r.total} file${r.total === 1 ? '' : 's'}${r.total > r.uses.length ? `, showing ${r.uses.length}` : ''}` : `NOT FOUND: nothing uses "${r.ref}" (searched ${r.searched} files; prefabs are skipped)`,
  ...r.uses.map((u) => `  ${u.path} (${u.from}): ${u.at.slice(0, 4).join(', ')}${u.at.length > 4 ? ` and ${u.at.length - 4} more` : ''}`),
  ...(r.unread.length ? [`${r.unread.length} files mention it but could not be read as JSON: ${r.unread.slice(0, 5).join(', ')}`] : [])].join('\n');
