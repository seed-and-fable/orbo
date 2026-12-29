#!/usr/bin/env node
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SetupError, UsageError, samePath, target, writeOptions } from './lib/env.mjs';
import { engineInfo, sync } from './lib/engine.mjs';
import { formatLookup, lookup } from './lib/api.mjs';
import * as assets from './lib/assets.mjs';
import { checkTerms, formatTerms } from './lib/terms.mjs';
import { doctor, formatDoctor } from './lib/doctor.mjs';
import { guard } from './lib/guard.mjs';

const HELP = `Orbo: your complete Hytale development and modding harness

  orbo doctor [--for code|models]    check every tool, its version and this mod
  orbo sync [--engine 0.8.3|latest]  get the official server jar
            [--patchline pre-release] [--from-install] [--schemas] [--force]
  orbo api <Class[#member]> [--all]  is it in this version, and what is its signature?
  orbo asset find <words> [--type Item] [--limit 30]
  orbo asset show <name or path>     print one asset and what it inherits from
  orbo asset refs <name>             which assets use it
  orbo terms [folder or jar]         check for copied game files and decompilers
  orbo config --home <Hytale folder> [--java <JDK folder>]

Add --json for machine-readable output.
Exit codes: 0 found or fine, 1 not found or a check failed, 2 bad command, 3 setup problem.`;

const FLAGS = new Set(['json', 'all', 'force', 'schemas', 'from-install', 'help']);
export function parseArgs(argv) {
  const words = [], opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { words.push(a); continue; }
    const [key, inline] = a.slice(2).split(/=(.*)/s);
    const name = key.replace(/-(\w)/g, (_, c) => c.toUpperCase());
    if (FLAGS.has(key)) opts[name] = true;
    else if (inline !== undefined) opts[name] = inline;
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts[name] = argv[++i];
    else throw new UsageError(`${a} needs a value`);
  }
  for (const n of ['limit', 'max']) if (opts[n] !== undefined && !(opts[n] = Number(opts[n]))) throw new UsageError(`--${n} needs a number`);
  return { words, opts };
}

// What Claude Code sends a hook, or nothing when a person runs the command.
function hookInput() {
  try { return process.stdin.isTTY ? {} : JSON.parse(fs.readFileSync(0, 'utf8')); } catch { return {}; }
}

export async function main(argv, say = console.log, warn = console.error) {
  const { words: [command, ...rest], opts } = parseArgs(argv);
  const print = (data, text) => say(opts.json ? JSON.stringify(data, null, 2) : text);
  const need = (what) => { if (!rest.length) throw new UsageError(`${command} needs ${what}`); };
  switch (opts.help ? 'help' : command) {
    case 'doctor': { const r = await doctor(opts); print(r, formatDoctor(r)); return r.ok ? 0 : 1; }
    case 'sync': { const info = await sync(opts, opts.json ? () => {} : say); print(info, `Ready: Hytale ${info.version} (${info.patchline})`); return 0; }
    case 'api': { need('a class name'); const r = lookup(rest.join(' '), opts); print(r, formatLookup(r, opts)); return r.found ? 0 : 1; }
    case 'asset': {
      const [verb, ...what] = rest;
      const ref = what.join(' ');
      if (!['find', 'show', 'refs'].includes(verb) || !ref) throw new UsageError('Use: orbo asset find|show|refs <name>');
      if (verb === 'find') { const r = assets.find(ref, opts); print(r, assets.formatFind(r)); return r.total ? 0 : 1; }
      if (verb === 'refs') { const r = assets.refs(ref, opts); print(r, assets.formatRefs(r)); return r.total ? 0 : 1; }
      const r = assets.show(ref, opts);
      print(r, assets.formatShow(r, r.found ? [] : assets.near(ref, opts)));
      return r.found ? 0 : 1;
    }
    case 'terms': { const r = checkTerms(rest[0], opts); print(r, formatTerms(r)); return r.problems.length ? 1 : 0; }
    case 'config': {
      const patch = {};
      if (opts.home) {
        if (!fs.existsSync(path.join(opts.home, 'install'))) throw new SetupError(`${opts.home} has no install folder in it`, 'Choose the Hytale folder that contains install and UserData');
        patch.hytaleHome = path.resolve(opts.home);
      }
      if (opts.java) patch.javaHome = path.resolve(opts.java);
      if (!Object.keys(patch).length) throw new UsageError('Use: orbo config --home <folder>');
      const saved = writeOptions(patch); print(saved, 'Saved. Run orbo doctor to check it.'); return 0;
    }
    case 'context': {
      const t = target();
      if (!t.pin.version) return 0; // not a Hytale mod, so stay quiet
      const synced = engineInfo(t.version);
      const hello = synced ? `Orbo here. Hytale ${t.version} is synced and ready.` : `Orbo here. This mod needs Hytale ${t.version}, and I don't have it yet. Ask me to sync it.`;
      say(JSON.stringify({
        ...(['startup', 'clear'].includes(hookInput().source) && { systemMessage: hello }),
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: `This mod uses Orbo, a Hytale harness. It is pinned to Hytale ${t.version} (${t.patchline}).${synced ? '' : ' Its engine jar is not synced yet: use the orbo sync tool.'} Check every com.hypixel.hytale class, member and asset name with the orbo tools before using it. Never decompile or disassemble the engine.`,
        },
      }));
      return 0;
    }
    case 'guard': { const reason = guard(fs.readFileSync(0, 'utf8')); if (reason) { warn(reason); return 2; } return 0; }
    case undefined: case 'help': say(HELP); return 0;
    default: throw new UsageError(`Unknown command: ${command}`);
  }
}

if (process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => {
    if (e instanceof UsageError) { console.error(`${e.message}\n\n${HELP}`); process.exitCode = 2; }
    else if (e instanceof SetupError) { console.error(`COULD NOT CHECK: ${e.message}\n-> ${e.fix}`); process.exitCode = 3; }
    else { console.error(`COULD NOT CHECK: ${e.stack}`); process.exitCode = 3; }
  });
}
