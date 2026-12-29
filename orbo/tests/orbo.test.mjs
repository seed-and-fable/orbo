import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defaultHytaleHomes, isExact, javaMajor, samePath } from '../scripts/lib/env.mjs';
import { blockbenchData, blockbenchPaths, howTo, hytaleModelsVersion, older, plistVersion, requirements, versionIn } from '../scripts/lib/tools.mjs';
import { check, checkCommand } from '../scripts/lib/guard.mjs';
import { nearest, parseQuery } from '../scripts/lib/api.mjs';
import { parseServerVersion } from '../scripts/lib/engine.mjs';
import { withZip } from '../scripts/lib/zip.mjs';
import { gameFiles, put, temp, world, writeZip } from './fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ORBO = path.join(here, '..', 'scripts', 'orbo.mjs');
let w, server, env, hits;

const orbo = (args, extra = {}) => new Promise((resolve) => {
  const p = spawn(process.execPath, [ORBO, ...args], { cwd: extra.cwd || w.mod, env: { ...env, ...extra.env } });
  let out = '', err = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  if (extra.input !== undefined) p.stdin.end(extra.input); else p.stdin.end();
  p.on('close', (code) => resolve({ code, out, err }));
});

before(async () => {
  w = world();
  hits = [];
  const sha1 = crypto.createHash('sha1').update(w.jar).digest('hex');
  server = http.createServer((req, res) => {
    hits.push(req.url);
    const v = /Server-([\d.]+)\.jar(\.sha1)?$/.exec(req.url);
    if (req.url.endsWith('maven-metadata.xml')) return res.end('<metadata><versioning><latest>0.8.3</latest><release>0.8.3</release></versioning></metadata>');
    if (!v || !['0.8.3', '0.8.2'].includes(v[1])) { res.statusCode = 404; return res.end(); }
    if (v[2]) return res.end(v[1] === '0.8.2' ? 'f'.repeat(40) : `${sha1}  Server.jar`);
    return res.end(w.jar);
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  env = { ...process.env, HYTALE_HOME: w.home, ORBO_DATA: w.data, ORBO_MAVEN: `http://127.0.0.1:${server.address().port}` };
  const r = await orbo(['sync']);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /sha1 matches Maven/);
});
after(() => { server.close(); w.clean(); });

test('install folders for each system', () => {
  assert.deepEqual(defaultHytaleHomes('win32', { APPDATA: 'C:\\Users\\Sam\\AppData\\Roaming' }, 'C:\\Users\\Sam'), ['C:\\Users\\Sam\\AppData\\Roaming\\Hytale']);
  assert.deepEqual(defaultHytaleHomes('win32', {}, 'C:\\Users\\Sam'), ['C:\\Users\\Sam\\AppData\\Roaming\\Hytale']);
  assert.deepEqual(defaultHytaleHomes('darwin', {}, '/Users/sam'), ['/Users/sam/Library/Application Support/Hytale']);
  assert.equal(blockbenchPaths('win32', { LOCALAPPDATA: 'C:\\L' })[0], 'C:\\L\\Programs\\Blockbench\\Blockbench.exe');
  assert.equal(blockbenchPaths('darwin', {}, '/Users/sam')[0], '/Applications/Blockbench.app');
});

test('the tool starts whatever case Windows gives the drive letter', () => {
  const same = (p) => p;
  assert.ok(samePath('c:\\Mods\\orbo\\scripts\\orbo.mjs', 'C:\\Mods\\orbo\\scripts\\orbo.mjs', same));
  assert.ok(!samePath('C:\\a.mjs', 'C:\\b.mjs', same));
});

test('version parsing', () => {
  for (const v of ['0.8.3', '0.8.0-pre.3', '2026.02.19-1a311a592']) assert.ok(isExact(v), v);
  for (const v of ['0.+', '0.8.+', '>=0.8.0', '^0.8.0', 'latest', '', null]) assert.ok(!isExact(v), String(v));
  assert.equal(parseServerVersion('HytaleServer v0.8.3 (release)'), '0.8.3');
  assert.equal(parseServerVersion('nothing here'), null);
  assert.equal(javaMajor('openjdk version "25.0.1" 2025-10-21'), 25);
  assert.equal(javaMajor('java version "1.8.0_401"'), 8);
  assert.deepEqual(parseQuery('com/a/Outer$Inner#go(int, String)'), { type: 'com.a.Outer.Inner', member: 'go' });
  assert.deepEqual(nearest('getTaskRegistery', ['getTaskRegistry', 'setup']), ['getTaskRegistry']);
});

test('sync: reuse, wrong version, bad checksum, loose pins, latest', async () => {
  const again = await orbo(['sync']);
  assert.match(again.out, /already here/);
  const missing = await orbo(['sync', '--engine', '9.9.9']);
  assert.equal(missing.code, 3); assert.match(missing.err, /not on Hytale's release Maven/);
  const bad = await orbo(['sync', '--engine', '0.8.2']);
  assert.equal(bad.code, 3); assert.match(bad.err, /does not match its published checksum/);
  assert.ok(!fs.existsSync(path.join(w.data, 'engine', '0.8.2', 'Server-0.8.2.jar')));
  const loose = await orbo(['sync', '--engine', '0.+']);
  assert.equal(loose.code, 3); assert.match(loose.err, /not one exact version/);
  assert.equal((await orbo(['sync', '--engine', 'latest'])).code, 0);
  assert.ok(hits.every((u) => !u.includes('sources')), 'the sources jar is never requested');
});

test('sync: from the install, offline, schemas, damaged cache', async () => {
  const data = path.join(w.root, 'data2');
  const offline = { ORBO_DATA: data, ORBO_MAVEN: 'http://127.0.0.1:9' };
  const down = await orbo(['sync'], { env: offline });
  assert.equal(down.code, 3); assert.match(down.err, /--from-install/);
  const local = await orbo(['sync', '--from-install', '--schemas'], { env: offline });
  assert.equal(local.code, 0, local.err); assert.match(local.out, /Saved 1 schemas/);
  assert.ok(fs.existsSync(path.join(data, 'engine', '0.8.3', 'schemas', 'Item.json')));
  fs.appendFileSync(path.join(data, 'engine', '0.8.3', 'Server-0.8.3.jar'), 'x');
  const fixed = await orbo(['sync', '--from-install'], { env: offline });
  assert.match(fixed.out, /has changed/); assert.equal(fixed.code, 0);
  const mismatch = await orbo(['sync', '--from-install', '--engine', '0.8.4'], { env: offline });
  assert.equal(mismatch.code, 3); assert.match(mismatch.err, /Your install is 0\.8\.3/);
});

test('api: members, overloads, inheritance and generics', async () => {
  const r = await orbo(['api', 'PluginBase#getTaskRegistry']);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /FOUND in Hytale 0\.8\.3 \(release\)/);
  assert.match(r.out, /public com\.hypixel\.hytale\.server\.core\.plugin\.TaskRegistry getTaskRegistry\(\)/);
  assert.equal((await orbo(['api', 'TaskRegistry#schedule'])).out.match(/schedule\(/g).length, 2);
  assert.match((await orbo(['api', 'JavaPlugin#setup'])).out, /protected void setup\(\) {2}\(from PluginBase\)/);
  assert.match((await orbo(['api', 'PluginBase#pick'])).out, /<T extends java\.lang\.Comparable<T>> java\.util\.Map<java\.lang\.String, T> pick\(java\.lang\.Class<T>, java\.lang\.String\.\.\.\) throws java\.io\.IOException/);
  assert.match((await orbo(['api', 'HytaleServer'])).out, /oldWay\(\) {2}\[MARKED FOR REMOVAL\]/);
  assert.match((await orbo(['api', 'PluginBase$Holder'])).out, /class com\.hypixel\.hytale\.server\.core\.plugin\.PluginBase\.Holder/);
  assert.equal(JSON.parse((await orbo(['api', 'Holder', '--json'])).out).types.length, 2);
});

test('api: "not found" is never confused with "could not check"', async () => {
  const gone = await orbo(['api', 'HytaleServer#SCHEDULED_EXECUTOR']);
  assert.equal(gone.code, 1); assert.match(gone.out, /^NOT FOUND in Hytale 0\.8\.3/);
  for (const hidden of ['PluginBase#secret', 'PluginBase#hidden']) assert.equal((await orbo(['api', hidden])).code, 1, hidden);
  assert.match((await orbo(['api', 'other.Inner'])).out, /is not open to mods/);
  assert.match((await orbo(['api', 'PluginBse'])).out, /Closest names: PluginBase/);
  const unsynced = await orbo(['api', 'PluginBase', '--engine', '0.7.0']);
  assert.equal(unsynced.code, 3); assert.match(unsynced.err, /COULD NOT CHECK/);
  const noJava = await orbo(['api', 'PluginBase'], { env: { ORBO_JAVA: '', JAVA_HOME: '', PATH: '', Path: '', ProgramFiles: '', LOCALAPPDATA: '' } });
  if (process.platform === 'linux') { assert.equal(noJava.code, 3); assert.match(noJava.err, /Java was not found/); }
});

test('assets: find, show, inheritance and use', async () => {
  const found = await orbo(['asset', 'find', 'staff frost']);
  assert.match(found.out, /Staff_Frost {2}\(game: Server\/Item\/Items\/Weapon\/Staff_Frost\.json\)/);
  assert.equal((await orbo(['asset', 'find', 'staff', '--type', 'Particles'])).code, 1);
  const shown = await orbo(['asset', 'show', 'Staff_Moon']);
  assert.match(shown.out, /Staff_Moon\.json \(mod\)/);
  assert.match(shown.out, /Inherits from: Staff_Frost .* -> Template_Staff .* -> Template_Weapon/);
  assert.match((await orbo(['asset', 'show', 'Loop_A'])).out, /loops back/);
  assert.match((await orbo(['asset', 'show', 'Chill'])).out, /Several files share that name/);
  assert.match((await orbo(['asset', 'show', 'Common/Icons/ItemsGenerated/Staff_Frost.png'])).out, /binary file of 300 bytes/);
  const missing = await orbo(['asset', 'show', 'Staff_Frots']);
  assert.equal(missing.code, 1); assert.match(missing.out, /Closest names: Staff_Frost/);
  const refs = await orbo(['asset', 'refs', 'Staff_Frost']);
  assert.match(refs.out, /used by 2 files/); assert.match(refs.out, /Container\.Item\.ItemId/); assert.match(refs.out, /Staff_Moon\.json \(mod\): Parent/);
  assert.match(refs.out, /could not be read as JSON: Server\/Broken\.json/);
  assert.match((await orbo(['asset', 'refs', 'Common/Icons/ItemsGenerated/Staff_Frost.png'])).out, /Staff_Frost\.json \(game\): Icon/);
  assert.equal((await orbo(['asset', 'refs', 'Nobody'])).code, 1);
});

test('nothing from the game is saved to disk', () => {
  const saved = fs.readdirSync(w.data, { recursive: true }).map(String).filter((f) => !fs.statSync(path.join(w.data, f)).isDirectory()).map((f) => path.basename(f)).sort();
  assert.deepEqual(saved, ['Server-0.8.3.jar', 'engine.json', 'options.json']);
});

test('terms: copied files, bundled engine and decompilers are caught', async () => {
  assert.equal((await orbo(['terms'])).code, 0);
  const bad = path.join(w.root, 'bad mod');
  put(bad, { 'gradle.properties': 'hytale_version=0.8.3\n', 'build.gradle.kts': 'dependencies { tools("org.vineflower:vineflower:1.11") }' });
  const copied = [...gameFiles()].find(([n]) => n.endsWith('Template_Staff.json'))[1];
  put(bad, { 'src/main/resources/Server/Renamed.json': JSON.stringify(copied), 'libs/HytaleServer.jar': 'x' });
  const r = await orbo(['terms'], { cwd: bad });
  assert.equal(r.code, 1);
  assert.match(r.out, /Renamed\.json: Identical to the game file .*Template_Staff\.json/);
  assert.match(r.out, /Uses the decompiler vineflower/); assert.match(r.out, /libs\/HytaleServer\.jar: Game file inside the mod folder/);
  const jar = path.join(w.root, 'shipped.jar');
  writeZip(jar, [['com/hypixel/hytale/X.class', 'x'], ['Server/Copy.json', JSON.stringify(copied)]]);
  const j = await orbo(['terms', jar]);
  assert.match(j.out, /Contains 1 files from the Hytale server/); assert.match(j.out, /Server\/Copy\.json: Identical/);
});

test('guard: blocks decompiling on Windows and Mac shells, allows normal work', () => {
  for (const c of ['javap -p Foo', 'cd x && javap -c Foo', '& "C:\\Program Files\\Java\\jdk-25\\bin\\javap.exe" -cp a.jar B', 'java -jar tools/cfr-0.152.jar server.jar', 'java -jar vineflower.jar a b',
    './gradlew prepareDecompiledSourcesForIde', '.\\gradlew.bat :mod:decompileServer', 'git clone https://github.com/HypixelStudios/hytale-shared-source.git', 'unzip Server-0.8.3-sources.jar', 'find . -name "*.class" | xargs javap', 'FOO=1 jadx a.jar', 'bash -c "javap Foo"', 'bash -lc "cd x && javap Foo"', 'powershell -NoProfile -Command "javap Foo"', 'cmd /c javap Foo', 'find . -name "*.class" -exec javap {} +']) assert.ok(checkCommand(c), c);
  for (const c of ['./gradlew build', '.\\gradlew.bat test', 'java -jar HytaleServer.jar --help', 'git commit -m "remove javap from docs"', 'grep -rn vineflower README.md', 'javac -d out A.java', 'npm test', 'echo done', 'bash -c "npm test"', 'powershell -Command "Get-ChildItem"', 'find . -name "*.java" -exec wc -l {} +', 'git log --grep=decompile']) assert.equal(checkCommand(c), null, c);
  const places = { game: 'C:\\Users\\Sam\\AppData\\Roaming\\Hytale\\install\\release\\package\\game\\latest', data: 'C:\\Users\\Sam\\.orbo' };
  const write = (file_path) => check({ tool_name: 'Write', tool_input: { file_path } }, places);
  assert.ok(write('c:\\users\\sam\\appdata\\roaming\\Hytale\\install\\release\\package\\game\\latest\\Assets\\x.json'));
  assert.ok(write('C:/Users/Sam/.orbo/options.json'));
  assert.equal(write('C:\\Users\\Sam\\mods\\moon\\src\\A.java'), null);
  assert.ok(check({ tool_name: 'Read', tool_input: { file_path: '/Users/sam/hytale-shared-source/A.java' } }, places));
  assert.equal(check({ tool_name: 'Read', tool_input: { file_path: '/Users/sam/mod/A.java' } }, places), null);
});

test('guard and context as Claude Code calls them', async () => {
  const blocked = await orbo(['guard'], { input: JSON.stringify({ tool_name: 'PowerShell', tool_input: { command: 'javap Foo' } }) });
  assert.equal(blocked.code, 2); assert.match(blocked.err, /Blocked by Orbo/);
  assert.equal((await orbo(['guard'], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }) })).code, 0);
  assert.equal((await orbo(['guard'], { input: 'not json' })).code, 3, 'a crash is not 0 or 2, so onFailure blocks');
  const start = async (source, env) => JSON.parse((await orbo(['context'], { env, input: JSON.stringify({ hook_event_name: 'SessionStart', source }) })).out);
  const fresh = await start('startup');
  assert.equal(fresh.systemMessage, 'Orbo here. Hytale 0.8.3 is synced and ready.');
  assert.match(fresh.hookSpecificOutput.additionalContext, /pinned to Hytale 0\.8\.3 \(release\)/);
  assert.equal((await start('compact')).systemMessage, undefined, 'no greeting in the middle of a session');
  assert.match((await start('startup', { ORBO_DATA: path.join(w.root, 'data5') })).systemMessage, /don't have it yet/);
  assert.equal((await orbo(['context'], { cwd: temp('empty') })).out, '');
});

test('minimum versions: comparing, reading and never passing an unknown', () => {
  for (const [a, b] of [['5.1.9', '5.2.0'], ['9.0', '9.1.0'], ['2.1.99', '2.1.323'], ['0.11.4', '0.12.0']]) { assert.ok(older(a, b), `${a} < ${b}`); assert.ok(!older(b, a)); }
  for (const [a, b] of [['5.10.0', '5.2.0'], ['9.1', '9.1.0'], ['25.0.5.1', '25.0.0'], ['0.8.0-pre.3', '0.8.0']]) assert.ok(!older(a, b), `${a} >= ${b}`);
  assert.equal(versionIn('git version 2.47.1.windows.2'), '2.47.1'); assert.equal(versionIn('2.1.358 (Claude Code)'), '2.1.358'); assert.equal(versionIn('unknown'), null);
  assert.equal(plistVersion('<key>CFBundleShortVersionString</key>\n\t<string>5.2.4</string>'), '5.2.4'); assert.equal(plistVersion(null), null);
  assert.equal(hytaleModelsVersion('var p = {\n name: "hytale-blockbench-plugin",\n version: "0.12.0", x: 1 }'), '0.12.0'); assert.equal(hytaleModelsVersion('var a={version:"9.9.9"}'), null);
  assert.equal(blockbenchData('win32', { APPDATA: 'C:\\R' }, 'C:\\U'), 'C:\\R\\Blockbench'); assert.equal(blockbenchData('darwin', {}, '/Users/c'), '/Users/c/Library/Application Support/Blockbench');
  for (const [id, t] of Object.entries(requirements().tools)) { assert.ok(t.min && t.why && ['code', 'models'].includes(t.for), id); for (const os of ['win32', 'darwin']) assert.ok(howTo(t, os).length > 5, `${id} ${os}`); }
});

// A stand-in for the Blockbench MCP plugin. It speaks the same protocol over the same address.
const fakeBlockbench = async (t, { app = '5.2.4', plugin = '1.11.0', formats = ['hytale_character', 'hytale_prop'], name = 'Blockbench MCP', stream = false } = {}) => {
  const seen = [];
  const s = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      const m = body ? JSON.parse(body) : {}; seen.push(req.method === 'DELETE' ? 'DELETE' : m.method);
      if (m.method !== 'initialize' && req.headers['mcp-session-id'] !== 's1') { res.statusCode = 404; return res.end(); }
      res.setHeader('mcp-session-id', 's1');
      if (m.id === undefined) { res.statusCode = 202; return res.end(); }
      const about = { blockbench: { version: app }, plugin: { version: plugin }, formats: formats.map((id) => ({ id })) };
      const result = m.method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name, version: plugin } } : { content: [{ type: 'text', text: JSON.stringify(about) }] };
      const out = JSON.stringify({ jsonrpc: '2.0', id: m.id, result });
      res.setHeader('content-type', stream ? 'text/event-stream' : 'application/json'); return res.end(stream ? `event: message\ndata: ${out}\n\n` : out);
    });
  });
  await new Promise((r) => { s.listen(0, '127.0.0.1', r); });
  t.after(() => { s.closeAllConnections(); s.close(); }); // also when the test fails, or the run would never end
  return { url: `http://127.0.0.1:${s.address().port}/bb-mcp`, seen };
};
const CLOSED = 'http://127.0.0.1:9/bb-mcp';

test('doctor: every tool present and new enough', async (t) => {
  const bb = await fakeBlockbench(t), data = path.join(w.root, 'bb ok');
  put(data, { 'plugins/hytale_plugin.js': 'x={name: "hytale-blockbench-plugin", version: "0.12.0"}', 'plugins/mcp.js': 'x' });
  put(w.mod, { 'gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://services.gradle.org/distributions/gradle-9.1.0-bin.zip\n' });
  const r = await orbo(['doctor'], { env: { ORBO_BLOCKBENCH_URL: bb.url, ORBO_BLOCKBENCH_DATA: data } });
  assert.match(r.out, /OK {4}Node +\d/); assert.match(r.out, /OK {4}Gradle +9\.1\.0, from this mod's wrapper/); assert.match(r.out, /OK {4}Hytale +0\.8\.3 at /);
  assert.match(r.out, /OK {4}Orbo's MCP server/);
  assert.match(r.out, /OK {4}Blockbench +5\.2\.4/); assert.match(r.out, /OK {4}Hytale Models plugin +0\.12\.0/); assert.match(r.out, /OK {4}Blockbench MCP plugin +1\.11\.0/); assert.match(r.out, /OK {4}Blockbench link +open, and it knows/);
  assert.match(r.out, /OK {4}API lookup +finds a current method and rejects a removed one/); assert.match(r.out, /OK {4}Game and pin +the same version/); assert.match(r.out, /OK {4}Hytale terms/);
  assert.deepEqual(bb.seen, ['initialize', 'notifications/initialized', 'tools/call', 'DELETE'], 'it asks one question and leaves');
});

test('doctor: tools that are too old fail with the minimum and a fix', async (t) => {
  const bb = await fakeBlockbench(t, { app: '5.1.4', plugin: '1.9.0', formats: ['free'], stream: true }), data = path.join(w.root, 'bb old');
  put(data, { 'plugins/hytale_plugin.js': 'x={name: "hytale-blockbench-plugin", version: "0.9.2"}' });
  const old = path.join(w.root, 'old mod'); put(old, { 'gradle.properties': 'hytale_version=0.8.3\n', 'gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.14-bin.zip\n' });
  const r = await orbo(['doctor'], { cwd: old, env: { ORBO_BLOCKBENCH_URL: bb.url, ORBO_BLOCKBENCH_DATA: data } });
  assert.equal(r.code, 1);
  assert.match(r.out, /FAIL {2}Gradle +8\.14, .*needs 9\.1\.0 or later/); assert.match(r.out, /FAIL {2}Blockbench +5\.1\.4 \(needs 5\.2\.0 or later/);
  assert.match(r.out, /FAIL {2}Hytale Models plugin +0\.9\.2 \(needs 0\.12\.0/); assert.match(r.out, /FAIL {2}Blockbench MCP plugin +1\.9\.0 \(needs 1\.11\.0/); assert.match(r.out, /FAIL {2}Blockbench link +open, but the Hytale formats are missing/);
});

test('doctor: missing tools, a closed Blockbench and unreadable versions', async (t) => {
  const empty = { ORBO_BLOCKBENCH_URL: CLOSED, ORBO_BLOCKBENCH_DATA: path.join(w.root, 'none'), HYTALE_HOME: path.join(w.root, 'nowhere'), ORBO_DATA: path.join(w.root, 'data3') };
  const bad = await orbo(['doctor'], { cwd: temp('none'), env: empty });
  assert.equal(bad.code, 1);
  assert.match(bad.out, /FAIL {2}Hytale +not found in/); assert.match(bad.out, /FAIL {2}Hytale Models plugin +not found/); assert.match(bad.out, /FAIL {2}Blockbench MCP plugin +not found[^]*Load Plugin from URL/);
  assert.match(bad.out, /WARN {2}Mod folder/); assert.match(bad.out, /WARN {2}Blockbench link +Blockbench is not open/);
  const data = path.join(w.root, 'bb closed'); put(data, { 'plugins/hytale_plugin.js': 'minified', 'plugins/mcp.js': 'x' });
  const closed = await orbo(['doctor', '--for', 'models'], { env: { ...empty, ORBO_BLOCKBENCH_DATA: data } });
  assert.match(closed.out, /WARN {2}Hytale Models plugin +found, but its version could not be read/); assert.match(closed.out, /WARN {2}Blockbench MCP plugin +installed, version unknown until Blockbench is open/);
  assert.ok(!/Node|Engine pin/.test(closed.out), '--for models leaves the code checks out');
  assert.ok(!/Blockbench/.test((await orbo(['doctor', '--for', 'code'])).out), '--for code leaves Blockbench out');
  assert.equal((await orbo(['doctor', '--for', 'music'])).code, 2);
  const other = await fakeBlockbench(t, { name: 'Something else' });
  assert.match((await orbo(['doctor', '--for', 'models'], { env: { ...empty, ORBO_BLOCKBENCH_URL: other.url } })).out, /something else is using port 3000/);
});

test('one name everywhere: plugin, server, command and version', () => {
  const root = path.join(here, '..');
  const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  const [plugin, pkg, mcp] = [json('.claude-plugin/plugin.json'), json('package.json'), json('.mcp.json')];
  assert.equal(plugin.name, 'orbo'); assert.deepEqual(Object.keys(mcp.mcpServers), ['orbo']); assert.deepEqual(Object.keys(pkg.bin), ['orbo']);
  assert.equal(plugin.version, pkg.version);
  assert.match(fs.readFileSync(path.join(root, 'server', 'index.mjs'), 'utf8'), new RegExp(`version: '${plugin.version}'`));
});

test('command line mistakes', async () => {
  assert.equal((await orbo(['nonsense'])).code, 2); assert.equal((await orbo(['api'])).code, 2); assert.equal((await orbo(['asset', 'find'])).code, 2);
  assert.equal((await orbo(['asset', 'find', 'x', '--limit', 'many'])).code, 2); assert.equal((await orbo([])).code, 0);
  assert.equal((await orbo(['config', '--home', w.root])).code, 3);
});

test('zip: more than 65,535 files', () => {
  const file = path.join(w.root, 'big.zip');
  writeZip(file, gameFiles(70000));
  withZip(file, (zip) => {
    assert.equal(zip.entries.size, 70011);
    assert.equal(zip.read('Common/Filler/f69999.bin').toString(), 'x');
    assert.equal(JSON.parse(zip.read('Server/Entity/Effects/Chill.json')).Duration, 3);
    assert.equal(zip.read('nope'), null);
  });
  fs.writeFileSync(file, 'not a zip at all');
  assert.throws(() => withZip(file, () => {}), /not a zip file/);
});

test('mcp server: handshake, list, calls and errors', () => {
  const ask = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'api', arguments: { symbol: 'PluginBase#getTaskRegistry' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'api', arguments: { symbol: 'HytaleServer#SCHEDULED_EXECUTOR' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'api', arguments: {} } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'asset_find', arguments: { words: 'frost', limit: 2 } } },
    { jsonrpc: '2.0', id: 7, method: 'what/ever' },
  ].map((m) => JSON.stringify(m)).join('\n');
  const run = (extra) => spawnSync(process.execPath, [path.join(here, '..', 'server', 'index.mjs')], { input: `${ask}\n`, encoding: 'utf8', env: { ...env, CLAUDE_PROJECT_DIR: w.mod, ...extra } }).stdout.trim().split('\n').map((l) => JSON.parse(l));
  const r = Object.fromEntries(run({}).map((m) => [m.id, m]));
  assert.equal(r[1].result.serverInfo.name, 'orbo'); assert.equal(r[2].result.tools.length, 7);
  assert.match(r[3].result.content[0].text, /^FOUND/); assert.equal(r[3].result.isError, false);
  assert.match(r[4].result.content[0].text, /^NOT FOUND/); assert.equal(r[4].result.isError, false);
  assert.equal(r[5].result.isError, true); assert.match(r[6].result.content[0].text, /showing 2/); assert.equal(r[7].error.code, -32601);
  const broken = Object.fromEntries(run({ ORBO_DATA: path.join(w.root, 'data4') }).map((m) => [m.id, m]));
  assert.equal(broken[3].result.isError, true); assert.match(broken[3].result.content[0].text, /COULD NOT CHECK/);
});
