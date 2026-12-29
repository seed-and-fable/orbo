// Finds each tool a Hytale modder needs and reads its real version.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findJava, run } from './env.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const requirements = () => JSON.parse(fs.readFileSync(path.join(root, 'requirements.json'), 'utf8'));

export const versionIn = (text) => /\d+(?:\.\d+)+/.exec(text || '')?.[0] || null;
export function older(a, b) {
  const [x, y] = [a, b].map((v) => v.split('-')[0].split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}
export const howTo = (tool, platform = process.platform) => tool.install[platform] || tool.install.any || `install ${tool.name} ${tool.min} or later`;

const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
// On Windows, gradle and some claude installs are .cmd or .bat files, which only a shell can start. The words are fixed, so nothing is injected.
const ask = (command, ...args) => { const win = process.platform === 'win32'; const r = win ? run([command, ...args].join(' '), [], { timeout: 30000, shell: true }) : run(command, args, { timeout: 30000 }); return r.code === 0 ? r.stdout + r.stderr : null; };

export const claudeVersion = () => versionIn(ask('claude', '--version'));
export const gitVersion = () => versionIn(ask('git', '--version'));

export function jdk() {
  const java = findJava();
  if (!java) return null;
  const modules = run(java.command, ['--list-modules'], { timeout: 30000 });
  return { ...java, version: versionIn(run(java.command, ['-version'], { timeout: 15000 }).stderr) || String(java.major), compiler: /jdk\.compiler/.test(modules.stdout) };
}

export function gradleVersion(mod) {
  const wrapper = mod && read(path.join(mod, 'gradle', 'wrapper', 'gradle-wrapper.properties'));
  if (wrapper) return { version: /gradle-(\d[\w.]*)-(?:bin|all)\.zip/.exec(wrapper)?.[1] || null, from: "this mod's wrapper", wrapper: true };
  const out = ask('gradle', '--version');
  return out ? { version: /Gradle (\d[\w.]*)/.exec(out)?.[1] || null, from: 'your computer', wrapper: false } : null;
}

export function blockbenchPaths(platform, env, home = env.HOME || '') {
  if (platform === 'win32') return [env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, 'Programs', 'Blockbench', 'Blockbench.exe'), env.ProgramFiles && path.win32.join(env.ProgramFiles, 'Blockbench', 'Blockbench.exe')].filter(Boolean);
  if (platform === 'darwin') return ['/Applications/Blockbench.app', path.posix.join(home, 'Applications', 'Blockbench.app')];
  return ['/usr/bin/blockbench', '/opt/Blockbench/blockbench'];
}

export function blockbenchData(platform, env, home) {
  if (platform === 'win32') return path.win32.join(env.APPDATA || path.win32.join(home, 'AppData', 'Roaming'), 'Blockbench');
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'Blockbench');
  return path.posix.join(env.XDG_CONFIG_HOME || path.posix.join(home, '.config'), 'Blockbench');
}

export const plistVersion = (xml) => versionIn(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)</.exec(xml || '')?.[1]);

function appVersion(app) {
  if (process.platform === 'darwin') return plistVersion(read(path.join(app, 'Contents', 'Info.plist')));
  if (process.platform !== 'win32') return null;
  const r = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-Item -LiteralPath $env:ORBO_APP).VersionInfo.ProductVersion'], { timeout: 20000, env: { ...process.env, ORBO_APP: app } });
  return r.code === 0 ? versionIn(r.stdout) : null;
}

const pluginFile = (dir, id) => read(path.join(dir, `${id}.js`)) || read(path.join(dir, id, `${id}.js`));
export const hytaleModelsVersion = (code) => /["']?name["']?:\s*["']hytale-blockbench-plugin["'],\s*["']?version["']?:\s*["']([\d.]+)/.exec(code || '')?.[1] || null;

// Asks the open Blockbench about itself. It only reads: one handshake, one question, then it closes the session.
export async function askBlockbench(url = process.env.ORBO_BLOCKBENCH_URL || 'http://localhost:3000/bb-mcp') {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const send = async (body) => {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }), signal: AbortSignal.timeout(4000) });
    const session = res.headers.get('mcp-session-id');
    if (session) headers['mcp-session-id'] = session;
    const text = await res.text();
    if (!res.ok) throw new Error(`answered ${res.status}`);
    if (!text.trim()) return null;
    const lines = text.trimStart().startsWith('{') ? [text] : text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5));
    return lines.map((l) => JSON.parse(l)).find((m) => m.id === body.id)?.result;
  };
  try {
    const hello = await send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'orbo', version: '1' } } });
    if (!/blockbench/i.test(hello?.serverInfo?.name || '')) return { open: true, blockbench: false };
    headers['mcp-protocol-version'] = hello.protocolVersion;
    await send({ method: 'notifications/initialized' });
    const answer = await send({ id: 2, method: 'tools/call', params: { name: 'get_capabilities', arguments: {} } });
    const about = answer?.structuredContent || JSON.parse(answer?.content?.[0]?.text || '{}');
    return { open: true, blockbench: true, plugin: hello.serverInfo.version, app: about.blockbench?.version || null, hytale: (about.formats || []).some((f) => /^hytale_/.test(f.id)) };
  } catch (e) {
    return { open: e.cause?.code !== 'ECONNREFUSED' && !/fetch failed|timeout|aborted/i.test(e.message), blockbench: false };
  } finally {
    // Wait for the goodbye, so a busy computer never leaves a session open in Blockbench.
    if (headers['mcp-session-id']) await fetch(url, { method: 'DELETE', headers, signal: AbortSignal.timeout(4000) }).catch(() => {});
  }
}

export async function blockbench(env = process.env, home = os.homedir(), platform = process.platform) {
  const live = await askBlockbench();
  const app = env.ORBO_BLOCKBENCH_APP || blockbenchPaths(platform, env, home).find((p) => fs.existsSync(p)) || null;
  const plugins = path.join(env.ORBO_BLOCKBENCH_DATA || blockbenchData(platform, env, home), 'plugins');
  const models = pluginFile(plugins, 'hytale_plugin');
  return {
    live, app, appVersion: live.app || (app && appVersion(app)),
    models: Boolean(models) || live.hytale || false, modelsVersion: hytaleModelsVersion(models),
    mcp: Boolean(pluginFile(plugins, 'mcp')) || live.blockbench, mcpVersion: live.plugin || null,
  };
}

// Starts Orbo's own server the way Claude Code does and checks that it answers.
export function orboServer() {
  const hello = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  const r = run(process.execPath, [path.join(root, 'server', 'index.mjs')], { input: `${hello}\n`, timeout: 15000 });
  try { return JSON.parse(r.stdout.split('\n')[0]).result.serverInfo.version; } catch { return null; }
}
