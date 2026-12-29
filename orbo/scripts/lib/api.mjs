// Answers "does this class or member exist in the pinned engine?" by asking the Java compiler.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SetupError, requireJava, run } from './env.mjs';
import { requireEngine } from './engine.mjs';
import { withZip } from './zip.mjs';

const PROBE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ApiProbe.java');

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

export function nearest(word, names, limit = 5) {
  const w = word.toLowerCase();
  return [...new Set(names)].map((n) => {
    const l = n.toLowerCase();
    return { n, score: l === w ? 0 : l.includes(w) || w.includes(l) ? 1 + Math.abs(l.length - w.length) / 100 : distance(w, l) };
  }).filter((x) => x.score <= Math.max(2, w.length / 3)).sort((a, b) => a.score - b.score || a.n.localeCompare(b.n)).slice(0, limit).map((x) => x.n);
}

export function parseQuery(query) {
  const [left, member] = query.trim().replace(/\(.*$/, '').split('#');
  return { type: left.trim().replaceAll('$', '.').replaceAll('/', '.'), member: member?.trim() || null };
}

// Class names come from the jar's file list.
export const classNames = (jar) => withZip(jar, (zip) => [...zip.entries.keys()]
  .filter((n) => n.endsWith('.class') && !/(^|\/)(module|package)-info\.class$/.test(n) && !/\$\d/.test(n) && !n.startsWith('META-INF/'))
  .map((n) => n.slice(0, -6).replaceAll('/', '.').replaceAll('$', '.')));

export function matchClasses(type, names) {
  if (names.includes(type)) return [type];
  const exact = names.filter((n) => n.endsWith(`.${type}`));
  return exact.length ? exact : names.filter((n) => n.toLowerCase().endsWith(`.${type.toLowerCase()}`));
}

export function probe(jar, classes) {
  const java = requireJava();
  const r = run(java.command, [PROBE, jar, ...classes], { timeout: 90000 });
  if (r.code !== 0) {
    throw new SetupError(/NO_COMPILER|ToolProvider/.test(r.stderr) ? 'This Java has no compiler in it' : `The compiler lookup failed (exit ${r.code}): ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-3).join(' ')}`,
      'Use a full JDK 25, not a runtime. Run: orbo doctor');
  }
  return JSON.parse(r.stdout.slice(r.stdout.indexOf('[')));
}

export function lookup(query, opts = {}) {
  const engine = requireEngine(opts);
  const { type, member } = parseQuery(query);
  if (!type) throw new SetupError('No class name was given', 'Example: orbo api PluginBase#getTaskRegistry');
  const base = { query, engine: engine.version, patchline: engine.patchline, jar: engine.info.jar };
  const names = classNames(engine.info.jar);
  const hits = matchClasses(type, names);
  if (!hits.length) return { ...base, found: false, missing: 'class', near: nearest(type.split('.').pop(), names.map((n) => n.split('.').pop())) };
  const types = probe(engine.info.jar, hits.slice(0, 12));
  if (!types.length) return { ...base, found: false, missing: 'public class', classes: hits, near: [] };
  if (!member) return { ...base, found: true, types };
  const matches = types.map((t) => ({ ...t, members: t.members.filter((m) => m.name === member) })).filter((t) => t.members.length);
  if (matches.length) return { ...base, found: true, member, types: matches };
  return { ...base, found: false, missing: 'member', member, classes: types.map((t) => t.name), near: nearest(member, types.flatMap((t) => t.members.map((m) => m.name))) };
}

const flag = (d) => (d === 'removal' ? '  [MARKED FOR REMOVAL]' : d === 'deprecated' ? '  [deprecated]' : '');

export function formatLookup(r, { all = false } = {}) {
  const head = `Hytale ${r.engine} (${r.patchline})`;
  if (!r.found) {
    const what = r.missing === 'member' ? `${r.classes.join(', ')} has no public or protected member named "${r.member}"`
      : r.missing === 'public class' ? `${r.classes.join(', ')} is not open to mods` : `There is no class "${parseQuery(r.query).type}"`;
    return `NOT FOUND in ${head}\n${what}${r.near.length ? `\nClosest names: ${r.near.join(', ')}` : ''}`;
  }
  const lines = [`FOUND in ${head}`];
  for (const t of r.types) {
    lines.push('', `${t.modifiers} ${t.kind} ${t.name}${t.typeParameters}${t.extends ? ` extends ${t.extends}` : ''}${t.implements ? ` implements ${t.implements}` : ''}${flag(t.deprecated)}`);
    const own = t.members.filter((m) => all || r.member || m.owner === t.name);
    for (const m of own) lines.push(`  ${m.modifiers} ${m.signature}${m.owner === t.name ? '' : `  (from ${m.owner.split('.').pop()})`}${flag(m.deprecated)}`);
    const hidden = t.members.length - own.length;
    if (hidden) lines.push(`  ${hidden} inherited members not shown. Add --all to see them.`);
  }
  return lines.join('\n');
}
