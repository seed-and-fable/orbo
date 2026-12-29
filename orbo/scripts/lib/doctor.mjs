// Checks every tool against its minimum version, then the mod itself, and says how to fix each problem.
import { UsageError, hytaleInstall, isExact, target } from './env.mjs';
import { engineInfo, installedVersion } from './engine.mjs';
import { lookup } from './api.mjs';
import { checkTerms } from './terms.mjs';
import * as tools from './tools.mjs';

export async function doctor(opts = {}) {
  if (opts.for && !['code', 'models'].includes(opts.for)) throw new UsageError('Use --for code or --for models');
  const wants = (group) => !opts.for || opts.for === group;
  const need = tools.requirements().tools;
  const rows = [];
  const add = (group, state, name, detail, fix = null) => rows.push({ group, state, name, detail, fix });
  // One rule for every tool: missing or too old fails, and an unreadable version is a warning, never a pass.
  const tool = (id, found, version, extra = '') => {
    const t = need[id], group = t.for === 'code' ? 'Tools' : 'Models';
    if (!found) return add(group, 'fail', t.name, `not found (needs ${t.min} or later)`, `To fix: ${tools.howTo(t)}`);
    if (!version) return add(group, 'warn', t.name, `found, but its version could not be read (needs ${t.min} or later)${extra}`, 'Check its version by hand');
    const old = tools.older(version, t.min);
    return add(group, old ? 'fail' : 'ok', t.name, `${version}${extra}${old ? ` (needs ${t.min} or later: ${t.why})` : ''}`, old ? `To fix: ${tools.howTo(t)}` : null);
  };

  const t = target(opts);
  const exact = isExact(t.version);
  const java = wants('code') ? tools.jdk() : null;
  const install = hytaleInstall({ patchline: t.patchline });

  if (wants('code')) {
    const claude = tools.claudeVersion();
    if (claude) tool('claude', true, claude);
    else add('Tools', 'warn', need.claude.name, `not on this terminal's path (needs ${need.claude.min} or later)`, 'Fine if you use Claude Code in the desktop app. Check its version there');
    tool('node', true, process.versions.node);
    if (java && java.major !== need.java.exactMajor) add('Tools', 'fail', need.java.name, `${java.version} at ${java.command} (needs ${need.java.exactMajor})`, `To fix: ${tools.howTo(need.java)}. If you have it already, run: orbo config --java "<JDK folder>"`);
    else if (java && !java.compiler) add('Tools', 'fail', need.java.name, `${java.version} at ${java.command} can run Java but not compile it`, `To fix: ${tools.howTo(need.java)}`);
    else tool('java', Boolean(java), java?.version, java ? ` at ${java.command}` : '');
    const git = tools.gitVersion();
    tool('git', Boolean(git), git);
    const gradle = tools.gradleVersion(t.pin.root);
    if (gradle?.wrapper && gradle.version && tools.older(gradle.version, need.gradle.min)) add('Tools', 'fail', need.gradle.name, `${gradle.version}, from ${gradle.from} (needs ${need.gradle.min} or later: ${need.gradle.why})`, `In the mod folder, set the version in gradle/wrapper/gradle-wrapper.properties to ${need.gradle.min} or later`);
    else tool('gradle', Boolean(gradle), gradle?.version, gradle ? `, from ${gradle.from}` : '');

    if (!install.found) add('Tools', 'fail', need.hytale.name, `not found in ${install.looked.join(' or ')}`, `To fix: ${tools.howTo(need.hytale)}. If it is somewhere else, run: orbo config --home "<folder that contains install>"`);
    else tool('hytale', true, java && installedVersion(install, java), ` at ${install.home}`);
    const server = tools.orboServer();
    add('Tools', server ? 'ok' : 'fail', "Orbo's MCP server", server ? `${server}, starts and answers` : 'did not start', server ? null : 'Reinstall the Orbo plugin, then run orbo doctor again');
  }

  if (wants('models')) {
    const b = await tools.blockbench();
    tool('blockbench', Boolean(b.app || b.live.blockbench), b.appVersion);
    tool('hytaleModels', b.models, b.modelsVersion);
    if (b.mcp && !b.mcpVersion) add('Models', 'warn', need.blockbenchMcp.name, `installed, version unknown until Blockbench is open (needs ${need.blockbenchMcp.min} or later)`, 'Open Blockbench, then run orbo doctor again');
    else tool('blockbenchMcp', b.mcp, b.mcpVersion);
    if (b.live.blockbench) add('Models', b.live.hytale ? 'ok' : 'fail', 'Blockbench link', b.live.hytale ? 'open, and it knows the Hytale formats' : 'open, but the Hytale formats are missing', b.live.hytale ? null : 'In Blockbench, turn on the Hytale Models plugin');
    else add('Models', 'warn', 'Blockbench link', b.live.open ? 'something else is using port 3000' : 'Blockbench is not open', b.live.open ? 'Close the other program, or change the port in the Blockbench MCP settings' : 'Open Blockbench when you want Claude to work on models');
  }

  if (wants('code') && !t.pin.root) add('Mod', 'warn', 'Mod folder', 'this folder is not a Hytale mod, so the mod checks were skipped', 'Run it again inside a mod whose gradle.properties has a line such as hytale_version=0.8.3');
  else if (wants('code')) {
    add('Mod', exact ? 'ok' : 'fail', 'Engine pin', t.version ? `${t.version}, from ${t.from}` : 'none', exact ? null : t.version ? 'Pin one exact version, for example hytale_version=0.8.3' : 'Add hytale_version=0.8.3 to gradle.properties');
    if (install.found && java && exact) {
      const v = installedVersion(install, java);
      if (v) add('Mod', v === t.version ? 'ok' : 'warn', 'Game and pin', v === t.version ? 'the same version' : `the game is ${v}, the mod is pinned to ${t.version}`, v === t.version ? null : 'Tests on this game may not match the version you build for');
    }
    const info = exact ? engineInfo(t.version) : null;
    if (exact) add('Mod', info ? 'ok' : 'fail', 'Engine jar', info ? `${info.version}, ${info.verified}` : 'not synced', info ? null : `Run: orbo sync --engine ${t.version}`);
    if (info && java) {
      try {
        const good = lookup('PluginBase#getTaskRegistry', opts), gone = lookup('HytaleServer#SCHEDULED_EXECUTOR', opts);
        const right = good.found && (tools.older(t.version, '0.8.0') || !gone.found);
        add('Mod', right ? 'ok' : 'fail', 'API lookup', right ? 'finds a current method and rejects a removed one' : `getTaskRegistry ${good.found ? 'found' : 'missing'}, SCHEDULED_EXECUTOR ${gone.found ? 'found' : 'missing'}`, right ? null : 'Do not trust orbo api on this version yet. Send this output back');
      } catch (e) { add('Mod', 'fail', 'API lookup', e.message, e.fix); }
    }
    if (install.found) {
      const terms = checkTerms(t.pin.root, opts);
      add('Mod', terms.problems.length ? 'fail' : 'ok', 'Hytale terms', terms.problems.length ? `${terms.problems.length} problems` : `${terms.checked} files checked`, terms.problems.length ? 'Run: orbo terms' : null);
    }
  }
  return { ok: rows.every((r) => r.state !== 'fail'), rows };
}

const closing = (r) => {
  if (!r.ok) return 'Not yet. Fix the FAIL lines, then run orbo doctor again.';
  return r.rows.some((x) => x.state === 'warn') ? 'Good to go. Look at the WARN lines when you get a chance.' : "All green. Let's build something.";
};

export const formatDoctor = (r) => {
  const mark = { ok: 'OK  ', warn: 'WARN', fail: 'FAIL' };
  const width = Math.max(...r.rows.map((x) => x.name.length));
  const lines = [];
  for (const group of [...new Set(r.rows.map((x) => x.group))]) {
    lines.push(group);
    for (const x of r.rows.filter((y) => y.group === group)) lines.push(`  ${mark[x.state]}  ${x.name.padEnd(width)}  ${x.detail}${x.fix ? `\n        ${' '.repeat(width)}  -> ${x.fix}` : ''}`);
    lines.push('');
  }
  return [...lines, closing(r)].join('\n');
};
