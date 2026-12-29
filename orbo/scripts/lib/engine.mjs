// Gets the official server jar for one pinned version. It never fetches or reads engine source.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { SetupError, dataDir, isExact, requireInstall, requireJava, requireTarget, run, writeOptions } from './env.mjs';

const MAVEN = process.env.ORBO_MAVEN || 'https://maven.hytale.com';
const base = (patchline) => `${MAVEN}/${patchline}/com/hypixel/hytale/Server`;

export const engineDir = (version) => path.join(dataDir(), 'engine', version);
export const engineJar = (version) => path.join(engineDir(version), `Server-${version}.jar`);

export function engineInfo(version) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(engineDir(version), 'engine.json'), 'utf8'));
    return fs.existsSync(info.jar) ? info : null;
  } catch { return null; }
}

export function requireEngine(opts) {
  const t = requireTarget(opts);
  const info = engineInfo(t.version);
  if (!info) throw new SetupError(`Engine ${t.version} has not been synced`, `Run: orbo sync --engine ${t.version}`);
  return { ...t, info };
}

const hashFile = (file, algorithm) => new Promise((resolve, reject) => {
  const h = crypto.createHash(algorithm);
  fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});

async function get(url) {
  let res;
  try { res = await fetch(url, { headers: { 'user-agent': 'orbo' } }); } catch (e) {
    throw new SetupError(`Could not reach ${new URL(url).host} (${e.cause?.code || e.message})`, 'Check your connection, or use the jar from your own install: orbo sync --from-install');
  }
  return res;
}

export async function latestVersion(patchline) {
  const res = await get(`${base(patchline)}/maven-metadata.xml`);
  if (!res.ok) throw new SetupError(`Hytale's Maven answered ${res.status} for the version list`, 'Pass a version yourself: orbo sync --engine 0.8.3');
  const xml = await res.text();
  const version = /<release>([^<]+)<\/release>/.exec(xml)?.[1] || /<latest>([^<]+)<\/latest>/.exec(xml)?.[1];
  if (!version) throw new SetupError('The version list has no release in it', 'Pass a version yourself: orbo sync --engine 0.8.3');
  return version;
}

export const parseServerVersion = (text) => /(?:^|\s)v?(\d+\.\d+\.\d+[^\s,)]*)/m.exec(text)?.[1] || null;

export function installedVersion(install, java = requireJava()) {
  if (!fs.existsSync(install.serverJar)) return null;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'orbo-version-'));
  try {
    const r = run(java.command, ['-jar', install.serverJar, '--version'], { cwd, timeout: 90000 });
    return parseServerVersion(r.stdout) || parseServerVersion(r.stderr);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

export async function sync(opts = {}, log = () => {}) {
  let t;
  if (opts.engine === 'latest') {
    const patchline = opts.patchline || 'release';
    t = { version: await latestVersion(patchline), patchline };
    log(`Latest ${patchline} version is ${t.version}`);
  } else t = requireTarget(opts);
  if (!isExact(t.version)) throw new SetupError(`"${t.version}" is not one exact version`, 'Use a version such as 0.8.3');

  const jar = engineJar(t.version);
  let info = engineInfo(t.version);
  if (info && !opts.force) {
    if (await hashFile(info.jar, 'sha256') !== info.sha256) { log('The saved jar has changed. Getting it again.'); info = null; }
    else log(`Engine ${t.version} is already here`);
  }
  if (!info || opts.force) {
    fs.mkdirSync(path.dirname(jar), { recursive: true });
    const tmp = `${jar}.part`;
    let source, verified;
    if (opts.fromInstall) {
      const install = requireInstall({ patchline: t.patchline });
      const actual = installedVersion(install);
      if (actual !== t.version) throw new SetupError(`Your install is ${actual || 'an unknown version'}, but the pin is ${t.version}`, 'Update the game or change the pin so they match');
      fs.copyFileSync(install.serverJar, tmp);
      source = 'your Hytale install'; verified = 'version matches';
    } else {
      const url = `${base(t.patchline)}/${t.version}/Server-${t.version}.jar`;
      log(`Downloading ${url}`);
      const res = await get(url);
      if (res.status === 404) throw new SetupError(`Version ${t.version} is not on Hytale's ${t.patchline} Maven`, 'Hytale keeps only recent versions there. Check the number, or run: orbo sync --engine latest');
      if (!res.ok || !res.body) throw new SetupError(`Hytale's Maven answered ${res.status}`, 'Try again later, or run: orbo sync --from-install');
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
      const sum = await get(`${url}.sha1`);
      if (sum.ok) {
        const expected = (await sum.text()).trim().split(/\s+/)[0].toLowerCase();
        if (expected !== await hashFile(tmp, 'sha1')) { fs.rmSync(tmp, { force: true }); throw new SetupError('The download does not match its published checksum', 'Run orbo sync again'); }
        verified = 'sha1 matches Maven';
      } else verified = 'no published checksum';
      source = url;
    }
    fs.renameSync(tmp, jar);
    info = { version: t.version, patchline: t.patchline, jar, source, verified, sha256: await hashFile(jar, 'sha256'), synced: new Date().toISOString() };
    fs.writeFileSync(path.join(engineDir(t.version), 'engine.json'), JSON.stringify(info, null, 2));
    log(`Saved engine ${t.version} (${verified})`);
  }
  writeOptions({ engine: t.version, patchline: t.patchline });
  if (opts.schemas) info.schemas = generateSchemas(t, info, log);
  return info;
}

// Uses the server's own --generate-schema option, in a temporary folder.
export function generateSchemas(t, info, log = () => {}) {
  const install = requireInstall({ patchline: t.patchline });
  const java = requireJava();
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'orbo-schema-'));
  const out = path.join(engineDir(t.version), 'schemas');
  try {
    fs.writeFileSync(path.join(cwd, 'permissions.json'), '{}');
    log('Asking the server for its asset schemas');
    const r = run(java.command, ['-jar', info.jar, '--generate-schema', '--assets', install.assetsZip, '--bare', '--auth-mode', 'offline', '--disable-sentry'], { cwd, timeout: 180000 });
    const files = fs.readdirSync(cwd, { recursive: true }).map(String).filter((f) => f.endsWith('.json') && path.basename(f) !== 'permissions.json');
    if (r.code !== 0 || !files.length) {
      const last = `${r.stdout}\n${r.stderr}`.trim().split(/\r?\n/).slice(-5).join('\n');
      throw new SetupError(`The server wrote no schemas (exit ${r.code})\n${last}`, 'Lookups still work without schemas. Send this output back so the command can be corrected for your version');
    }
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    for (const f of files) fs.copyFileSync(path.join(cwd, f), path.join(out, path.basename(f)));
    log(`Saved ${files.length} schemas`);
    return { dir: out, count: files.length };
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}
