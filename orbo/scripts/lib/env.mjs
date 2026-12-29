// Paths, settings and Java discovery for Windows, macOS and Linux.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export class SetupError extends Error {
  constructor(message, fix) { super(message); this.name = 'SetupError'; this.fix = fix; }
}

// A mistake in the command itself, as opposed to a setup problem.
export class UsageError extends Error {}

// True when the file was started directly. Case is ignored because Windows may give the drive as c: or C:.
export function samePath(a, b, real = fs.realpathSync) {
  return real(a).toLowerCase() === real(b).toLowerCase();
}

export const dataDir = (env = process.env, home = os.homedir()) =>
  env.ORBO_DATA || path.join(home, '.orbo');

const optionsFile = (env) => path.join(dataDir(env), 'options.json');

export function readOptions(env = process.env) {
  try { return JSON.parse(fs.readFileSync(optionsFile(env), 'utf8')); } catch { return {}; }
}

export function writeOptions(patch, env = process.env) {
  const next = { ...readOptions(env), ...patch };
  fs.mkdirSync(dataDir(env), { recursive: true });
  const tmp = `${optionsFile(env)}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, optionsFile(env));
  return next;
}

// Where the launcher puts Hytale. Pure, so every platform can be tested on any machine.
export function defaultHytaleHomes(platform, env, home) {
  if (platform === 'win32') {
    const roaming = env.APPDATA || path.win32.join(home, 'AppData', 'Roaming');
    return [path.win32.join(roaming, 'Hytale')];
  }
  if (platform === 'darwin') return [path.posix.join(home, 'Library', 'Application Support', 'Hytale')];
  return [
    path.posix.join(home, '.var', 'app', 'com.hypixel.HytaleLauncher', 'data', 'Hytale'),
    path.posix.join(env.XDG_DATA_HOME || path.posix.join(home, '.local', 'share'), 'Hytale'),
  ];
}

export function hytaleInstall({ patchline = 'release', env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  const chosen = env.HYTALE_HOME || readOptions(env).hytaleHome;
  const candidates = chosen ? [chosen] : defaultHytaleHomes(platform, env, home);
  const at = (root) => {
    const game = path.join(root, 'install', patchline, 'package', 'game', 'latest');
    return { home: root, patchline, game, assetsZip: path.join(game, 'Assets.zip'), serverJar: path.join(game, 'Server', 'HytaleServer.jar') };
  };
  const found = candidates.map(at).find((i) => fs.existsSync(i.assetsZip));
  return found ? { ...found, found: true } : { ...at(candidates[0]), found: false, looked: candidates };
}

export function requireInstall(opts) {
  const install = hytaleInstall(opts);
  if (!install.found) {
    throw new SetupError(`Assets.zip was not found under ${install.game}`,
      'Install Hytale with the launcher, or point orbo at it: orbo config --home "<folder that contains install>"');
  }
  return install;
}

// gradle.properties is the one place a mod pins its engine.
export function projectPin(cwd = process.cwd()) {
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    const file = path.join(dir, 'gradle.properties');
    if (fs.existsSync(file)) {
      const props = {};
      for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const m = /^\s*([^#!\s=:]+)\s*[=:]\s*(.*?)\s*$/.exec(line);
        if (m) props[m[1]] = m[2];
      }
      return { root: dir, file, version: props.hytale_version || props.hytale_build || null, patchline: props.patchline || null };
    }
    if (path.dirname(dir) === dir) return { root: null, file: null, version: null, patchline: null };
  }
}

export const isExact = (v) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v || '');

export function target({ engine, patchline, cwd } = {}) {
  const pin = projectPin(cwd);
  const saved = readOptions();
  const version = engine || pin.version || saved.engine || null;
  const from = engine ? 'command line' : pin.version ? pin.file : saved.engine ? 'last orbo sync' : null;
  return { version, patchline: patchline || pin.patchline || saved.patchline || 'release', from, pin };
}

export function requireTarget(opts) {
  const t = target(opts);
  if (!t.version) throw new SetupError('No engine version is set', 'Add hytale_version=0.8.3 to gradle.properties, or run: orbo sync --engine 0.8.3');
  if (!isExact(t.version)) throw new SetupError(`"${t.version}" is not one exact version`, `Pin one version in ${t.from}, for example hytale_version=0.8.3`);
  return t;
}

export function run(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: 'utf8', timeout: 60000, windowsHide: true, maxBuffer: 64 * 1024 * 1024, ...options });
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error || null, timedOut: r.error?.code === 'ETIMEDOUT' };
}

const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);

function javaCandidates(env) {
  const list = [];
  const add = (home) => home && list.push(path.join(home, 'bin', exe('java')));
  if (env.ORBO_JAVA) list.push(env.ORBO_JAVA);
  add(readOptions(env).javaHome);
  add(env.JAVA_HOME);
  if (process.platform === 'darwin') {
    const r = run('/usr/libexec/java_home', ['-v', '25'], { timeout: 5000 });
    if (r.code === 0) add(r.stdout.trim());
  }
  if (process.platform === 'win32') {
    for (const base of [env.ProgramFiles, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean)) {
      for (const vendor of ['Eclipse Adoptium', 'Java', 'Microsoft', 'Zulu', 'Amazon Corretto', 'BellSoft']) {
        const dir = path.join(base, vendor);
        if (!fs.existsSync(dir)) continue;
        for (const name of fs.readdirSync(dir)) if (/25/.test(name)) add(path.join(dir, name));
      }
    }
  }
  list.push(exe('java'));
  return list;
}

export const javaMajor = (text) => {
  const m = /version "(\d+)(?:\.(\d+))?/.exec(text);
  return m ? Number(m[1] === '1' ? m[2] : m[1]) : null;
};

let cachedJava;
export function findJava(env = process.env) {
  if (cachedJava) return cachedJava;
  let best = null;
  for (const command of javaCandidates(env)) {
    if (path.isAbsolute(command) && !fs.existsSync(command)) continue;
    const r = run(command, ['-version'], { timeout: 15000 });
    const major = javaMajor(r.stderr + r.stdout);
    if (r.code !== 0 || !major) continue;
    if (!best || major === 25 || (best.major !== 25 && major > best.major)) best = { command, major };
    if (major === 25) break;
  }
  if (best) cachedJava = best;
  return best;
}

export function requireJava() {
  const java = findJava();
  if (!java) throw new SetupError('Java was not found', 'Install a JDK 25, for example Temurin 25 from adoptium.net');
  return java;
}
