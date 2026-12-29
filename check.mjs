// Checks the whole repository. Run it before every merge: node check.mjs
// --no-skips turns a skipped check into a failure. The build server uses it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { problems as planProblems } from './docs/plan/plan.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(root, ...p);
const read = (...p) => fs.readFileSync(at(...p), 'utf8').replaceAll('\r\n', '\n');
const json = (...p) => JSON.parse(read(...p));
const LIMIT = 5 * 60 * 1000;
const run = (command, args) => {
  const win = process.platform === 'win32' && !path.isAbsolute(command);
  const r = win ? spawnSync([command, ...args].join(' '), { cwd: root, encoding: 'utf8', timeout: LIMIT, shell: true }) : spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: LIMIT });
  return { ok: r.status === 0, late: r.error?.code === 'ETIMEDOUT', missing: r.error?.code === 'ENOENT' || (win && r.status === 1 && /not recognized/i.test(r.stderr)), text: `${r.stdout || ''}${r.stderr || ''}` };
};

// In a git worktree .git is a file, and it holds the folder of the main checkout. Claude Code puts worktrees in .claude/worktrees/.
const files = fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative(root, path.join(f.parentPath || f.path, f.name)).replaceAll('\\', '/')).filter((f) => !/(^|\/)(\.git|node_modules)(\/|$)|^\.claude\/worktrees\//.test(f) && !f.endsWith('.DS_Store'));
const spec = read('docs', 'spec.md');
const section = (title) => { const from = spec.indexOf(`\n${title}\n`); if (from < 0) throw new Error(`the spec has no "${title}" section`); const rest = spec.slice(from + title.length + 2); const end = rest.search(/\n#{1,3} /); return end < 0 ? rest : rest.slice(0, end); };
const rows = (text) => text.split('\n').filter((l) => /^\|/.test(l)).slice(2).map((l) => l.split('|').slice(1, -1).map((c) => c.trim().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')));
const short = (v) => v.replace(/(\.0)+$/, '');

// Each check returns a list of problems. An empty list is a pass, and a string means it was skipped.
const checks = {
  'JSON files can be read': () => files.filter((f) => f.endsWith('.json')).flatMap((f) => { try { json(f); return []; } catch (e) { return [`${f}: ${e.message}`]; } }),

  'No Hytale or compiled files': () => files.filter((f) => /(^|\/)(Assets\.zip|HytaleServer[^/]*|Server-[\d.]+[^/]*)$|\.(jar|class)$/i.test(f)).map((f) => `${f} must not be in the repository`),

  'Safe to publish': () => {
    const rules = { 'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY/, 'an access token': /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|AKIA[0-9A-Z]{16}|xox[abp]-[\w-]{10,}|npm_[A-Za-z0-9]{30,})/, 'a personal folder path': /(\/Users\/|\/home\/|[A-Za-z]:[\\/]+Users[\\/]+)(?!sam\b|c\b)\w+/i, 'an email address': /[\w.+-]+@(?!example\.)[\w-]+\.(com|net|org|io|ca|dev)\b/i };
    const out = files.filter((f) => !/\.(png|jpg|ico)$/.test(f)).flatMap((f) => read(f).split('\n').flatMap((line, i) => Object.entries(rules).filter(([, r]) => r.test(line)).map(([what]) => `${f}:${i + 1} looks like ${what}`)));
    for (const f of files) if (/(^|\/)(\.env|id_rsa|credentials\.json|.*\.(pem|key|p12))$/.test(f)) out.push(`${f} should not be shared`);
    if (!fs.existsSync(at('LICENSE')) || read('LICENSE') !== read('orbo', 'LICENSE')) out.push('LICENSE and orbo/LICENSE must both exist and match');
    if (!/^MIT License/.test(read('LICENSE'))) out.push('LICENSE is not the MIT licence');
    return out;
  },

  'One version everywhere': () => {
    const v = json('orbo', '.claude-plugin', 'plugin.json').version;
    const seen = { 'orbo/package.json': json('orbo', 'package.json').version, 'orbo/server/index.mjs': /serverInfo: \{ name: 'orbo', version: '([^']+)'/.exec(read('orbo', 'server', 'index.mjs'))?.[1], 'docs/spec.md (Build order)': /\*\*Step \d is built\*\* as Orbo (\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?)/.exec(spec)?.[1] };
    return Object.entries(seen).filter(([, x]) => x !== v).map(([where, x]) => `${where} says ${x}, plugin.json says ${v}`);
  },

  'The manifest printed in the spec is the real one': () => {
    const printed = JSON.parse(/```json\n([^]*?)```/.exec(section('### Manifest'))[1]);
    return JSON.stringify(printed) === JSON.stringify(json('orbo', '.claude-plugin', 'plugin.json')) ? [] : ['docs/spec.md and orbo/.claude-plugin/plugin.json differ'];
  },

  'Minimum versions match the spec and README': () => {
    const need = Object.values(json('orbo', 'requirements.json').tools);
    const out = [];
    const compare = (where, table, all) => {
      const listed = Object.fromEntries(table.map((r) => [r[0], r[1]]));
      for (const t of need) if (listed[t.name] === undefined ? all : short(listed[t.name]) !== short(t.min)) out.push(`${where}: ${t.name} is ${listed[t.name] ?? 'missing'}, requirements.json says ${t.min}`);
    };
    compare('docs/spec.md', rows(section('### Setup and minimum versions')), true);
    compare('orbo/README.md', rows(read('orbo', 'README.md').split('## You need')[1].split('\n## ')[0]), false);
    return out;
  },

  'Every built command and skill is in the spec': () => {
    const help = run(process.execPath, [at('orbo', 'scripts', 'orbo.mjs'), 'help']).text;
    const commands = [...new Set([...help.matchAll(/^ {2}orbo (\w+)/gm)].map((m) => m[1]))];
    if (!commands.length) return ['orbo help lists no commands'];
    const table = rows(section('### The orbo command')).map((r) => r[0]).join(' '), skills = rows(section('## Skills')).map((r) => r[0]).join(' ');
    return [...commands.filter((c) => !table.includes(`orbo ${c}`)).map((c) => `orbo ${c} is not in the command table`), ...fs.readdirSync(at('orbo', 'skills')).filter((s) => !skills.includes(`\`${s}\``)).map((s) => `the ${s} skill is not in the skills table`)];
  },

  'Skill count matches the skills table': () => {
    const n = rows(section('## Skills')).length;
    return [...spec.matchAll(/(\d+) skills/g)].filter((m) => Number(m[1]) !== n).map((m) => `the spec says "${m[0]}", but the table has ${n}`);
  },

  'Links between files work': () => files.filter((f) => f.endsWith('.md')).flatMap((f) => [...read(f).replace(/```[^]*?```/g, '').matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)].filter((m) => !fs.existsSync(path.join(root, path.dirname(f), m[1]))).map((m) => `${f} links to ${m[1]}, which does not exist`)),

  'The build plan covers the spec, and no two tasks clash': () => planProblems(),

  'Claude Code accepts the plugin': () => {
    const out = [];
    for (const dir of ['orbo', '.']) {
      const r = run('claude', ['plugin', 'validate', '--strict', dir]);
      if (r.missing) return 'Claude Code is not on this path';
      if (!r.ok) out.push(r.text.trim());
    }
    return out;
  },

  'Tests pass': () => {
    const javac = run(process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'javac.exe' : 'javac') : 'javac', ['-version']);
    if (!javac.ok) return 'no JDK on this path (needs 21 or later)';
    const r = run(process.execPath, ['--test', '--test-reporter=tap', ...[['orbo', 'tests'], ['docs', 'plan']].flatMap((dir) => fs.readdirSync(at(...dir)).filter((f) => f.endsWith('.test.mjs')).map((f) => at(...dir, f)))]);
    if (r.late) return ['stopped after 5 minutes without finishing'];
    return r.ok ? [] : r.text.split('\n').filter((l) => /^not ok|^\s+error:/.test(l)).map((l) => l.trim());
  },
};

let failed = 0, skipped = 0;
for (const [name, check] of Object.entries(checks)) {
  let result;
  try { result = check(); } catch (e) { result = [e.message]; }
  const state = typeof result === 'string' ? 'SKIP' : result.length ? 'FAIL' : 'OK  ';
  if (state === 'FAIL') failed++;
  if (state === 'SKIP') skipped++;
  console.log(`${state}  ${name}${state === 'SKIP' ? `: ${result}` : ''}`);
  if (state === 'FAIL') for (const p of result) console.log(`        ${p.replaceAll('\n', '\n        ')}`);
}
const bad = failed || (skipped && process.argv.includes('--no-skips'));
console.log(`\n${bad ? 'Not ready to merge.' : 'Ready to merge.'} ${failed} failed, ${skipped} skipped.`);
process.exitCode = bad ? 1 : 0;
