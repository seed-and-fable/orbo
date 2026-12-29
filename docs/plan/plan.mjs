// Reads the tasks in this folder.
//   node docs/plan/plan.mjs           what can start now
//   node docs/plan/plan.mjs T204      one task
//   node docs/plan/plan.mjs check     problems in the plan. check.mjs runs this too
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(here, ...p), 'utf8').replaceAll('\r\n', '\n');
const FIELDS = ['Story', 'Spec', 'Needs', 'Owns', 'Edits', 'Size', 'Proof', 'Status'];
const PARTS = ['Build', 'Tests', 'Done when', 'Watch out for'];
const ALLOWED = { Size: ['S', 'M', 'L'], Proof: ['stand-in', 'real Hytale', 'person'], Status: ['todo', 'doing', 'done'] };
// Everyone may touch these, each in its own section.
const SHARED = ['docs/spec.md', 'docs/plan/'];

const cells = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
const plain = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replaceAll('\\|', '|').replace(/\s+/g, ' ').trim();
const paths = (s = '') => [...s.matchAll(/`([\w.\-/<>]+)`/g)].map((m) => m[1]).filter((p) => /[./]/.test(p));

export function load(files = fs.readdirSync(here).filter((f) => /^step-.*\.md$/.test(f)).sort()) {
  const tasks = [];
  for (const file of files) {
    for (const block of read(file).split(/^(?=## T\d)/m).slice(1)) {
      const [, id, title] = /^## (T\d+) (.+)/.exec(block) || [null, block.split('\n')[0], ''];
      const row = Object.fromEntries(block.split('\n').filter((l) => l.startsWith('| ')).map(cells).filter((c) => FIELDS.includes(c[0])).map((c) => [c[0], c[1]]).reverse());
      const parts = block.split(/^### /m).slice(1).map((p) => p.split('\n')[0].trim());
      tasks.push({ id, title, file, row, parts, text: block.trim(), needs: [...(row.Needs || '').matchAll(/T\d+/g)].map((m) => m[0]), owns: paths(row.Owns), edits: paths(row.Edits), spec: (row.Spec || '').split(';').map(plain).filter(Boolean) });
    }
  }
  return tasks;
}

const touches = (a, b) => a === b || (a.endsWith('/') && b.startsWith(a)) || (b.endsWith('/') && a.startsWith(b));

// Every heading, table row and numbered item in the spec that the plan has to cover.
export function specItems(spec = read('..', 'spec.md')) {
  const items = [];
  let heading = '', table = 0, fence = false;
  for (const line of spec.split('\n')) {
    if (/^\s*```/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const h = /^#{2,3} (.+)/.exec(line);
    if (h) { heading = plain(h[1]); items.push(heading); table = 0; continue; }
    table = line.startsWith('|') ? table + 1 : 0;
    if (table > 2) items.push(`${heading} > ${plain(cells(line)[0])}`);
    const n = /^(\d+)\. /.exec(line);
    if (n) items.push(`${heading} > ${n[1]}`);
  }
  return items;
}

export function coverage(text = read('coverage.md')) {
  return new Map(text.split('\n').filter((l) => l.startsWith('| ')).map(cells).filter((c) => c.length === 2 && !/^(-+|Part of the spec)$/.test(c[0])).map(([k, v]) => [plain(k), v]));
}

export function problems(tasks = load()) {
  const out = [], byId = new Map();
  for (const t of tasks) {
    const bad = (m) => out.push(`${t.file} ${t.id}: ${m}`);
    if (byId.has(t.id)) bad('this number is used twice');
    byId.set(t.id, t);
    for (const f of FIELDS) if (!t.row[f]) bad(`has no ${f}`);
    for (const [f, ok] of Object.entries(ALLOWED)) if (t.row[f] && !ok.includes(t.row[f])) bad(`${f} is "${t.row[f]}", not one of ${ok.join(', ')}`);
    for (const p of PARTS) if (!t.parts.includes(p)) bad(`has no "${p}" part`);
    if (!/^- \[[ x]\] /m.test(t.text.split('### Done when')[1] || '')) bad('"Done when" has no boxes to tick');
  }
  const headings = new Set(specItems().filter((i) => !i.includes(' > ')));
  for (const t of tasks) {
    for (const n of t.needs) if (!byId.has(n)) out.push(`${t.file} ${t.id}: needs ${n}, which does not exist`);
    for (const s of t.spec) if (!headings.has(s)) out.push(`${t.file} ${t.id}: the spec has no section "${s}"`);
  }
  const before = new Map();
  const all = (id, seen = []) => {
    if (before.has(id)) return before.get(id);
    if (seen.includes(id)) { out.push(`${[...seen, id].join(' -> ')} goes round in a circle`); return new Set(); }
    const set = new Set();
    for (const n of byId.get(id)?.needs || []) { set.add(n); for (const x of all(n, [...seen, id])) set.add(x); }
    before.set(id, set);
    return set;
  };
  for (const t of tasks) all(t.id);
  const shared = (p) => SHARED.some((s) => touches(s, p));
  tasks.forEach((a, i) => tasks.slice(i + 1).forEach((b) => {
    for (const p of a.owns) for (const q of b.owns) if (touches(p, q)) out.push(`${a.id} and ${b.id} both own ${p.length > q.length ? p : q}`);
    if (before.get(a.id).has(b.id) || before.get(b.id).has(a.id)) return;
    for (const p of [...a.owns, ...a.edits]) for (const q of [...b.owns, ...b.edits]) {
      if (touches(p, q) && !shared(p) && !(a.owns.includes(p) && b.owns.includes(q))) out.push(`${a.id} and ${b.id} could run together, and both change ${p.length > q.length ? p : q}`);
    }
  }));
  const covered = coverage(), items = new Set(specItems());
  for (const i of items) if (!covered.has(i)) out.push(`coverage.md has no line for "${i}"`);
  for (const [k, v] of covered) {
    if (!items.has(k)) out.push(`coverage.md lists "${k}", which is not in the spec`);
    for (const m of v.matchAll(/T\d+/g)) if (!byId.has(m[0])) out.push(`coverage.md: "${k}" names ${m[0]}, which does not exist`);
    if (!v) out.push(`coverage.md: "${k}" has no task or reason`);
  }
  const named = new Set([...covered.values()].flatMap((v) => [...v.matchAll(/T\d+/g)].map((m) => m[0])));
  for (const t of tasks) if (!named.has(t.id)) out.push(`${t.id} builds nothing that coverage.md lists`);
  return out;
}

export const ready = (tasks) => { const done = new Set(tasks.filter((t) => t.row.Status === 'done').map((t) => t.id)); return tasks.filter((t) => t.row.Status === 'todo' && t.needs.every((n) => done.has(n))); };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const tasks = load(), word = process.argv[2];
  if (word === 'check') {
    const list = problems(tasks);
    console.log(list.length ? list.join('\n') : `${tasks.length} tasks, no problems.`);
    process.exitCode = list.length ? 1 : 0;
  } else if (word) {
    const t = tasks.find((x) => x.id === word.toUpperCase());
    console.log(t ? `${t.text}\n\n(docs/plan/${t.file})` : `There is no task ${word}`);
    process.exitCode = t ? 0 : 1;
  } else {
    const list = ready(tasks);
    console.log(`${tasks.filter((t) => t.row.Status === 'done').length} of ${tasks.length} tasks done. These can start now:\n`);
    for (const t of list) console.log(`  ${t.id}  ${t.row.Size}  ${t.row.Proof.padEnd(11)}  ${t.title}`);
  }
}
