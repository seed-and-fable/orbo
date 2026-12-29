// The PreToolUse hook. Blocks actions Hytale's terms rule out before they run.
import path from 'node:path';
import { dataDir, hytaleInstall } from './env.mjs';

const TOOLS = new Set(['javap', 'cfr', 'vineflower', 'fernflower', 'procyon', 'procyon-decompiler', 'jadx', 'jadx-gui', 'jd-cli', 'jd-gui', 'krakatau', 'recaf', 'bytecode-viewer']);
const TASKS = /^:?([\w-]+:)*(prepareDecompiledSourcesForIde|decompile\w*|genSources\w*)$/i;
const SHELLS = /^(ba|z|da|k)?sh$|^(powershell|pwsh|cmd)$/;
const SOURCE = /hytale-shared-source|hytale-server-unpacked|(^|[\\/\s"'=])Server-[^\\/\s"']*-sources\.jar/i;

const toolName = (word) => path.win32.basename(word.replace(/^["'&]+|["']+$/g, '')).toLowerCase().replace(/\.(exe|bat|cmd|jar|sh)$/, '').replace(/-\d[\w.]*$/, '');
const words = (s) => s.match(/"[^"]*"|'[^']*'|[^\s"']+/g) || [];

export function checkCommand(command) {
  if (SOURCE.test(command)) return 'It touches Hytale engine source, which Orbo leaves alone';
  for (const part of command.split(/\|\||&&|[;|\n]|\$\(|`/)) {
    let list = words(part.trim());
    while (list.length && (/^\w+=/.test(list[0]) || ['&', 'sudo', 'env', 'time', 'nohup', 'command', 'exec', 'xargs', 'start', '(', '{'].includes(list[0].toLowerCase()))) list = list.slice(1);
    if (!list.length) continue;
    const first = toolName(list[0]);
    // A command handed to another shell, or run by find -exec, is checked the same way.
    const at = SHELLS.test(first) ? list.findIndex((w, i) => i && /^(-\w*c|-command|\/[ck])$/i.test(w)) : first === 'find' ? list.findIndex((w) => /^-(exec|execdir|ok)$/.test(w)) : -1;
    const nested = at > 0 && checkCommand(list.slice(at + 1).join(' ').replace(/^["']|["']$/g, ''));
    if (nested) return nested;
    if (TOOLS.has(first)) return `${first} takes compiled classes apart`;
    if (['java', 'javaw', 'npx', 'brew', 'scoop', 'winget', 'choco'].includes(first)) {
      const hit = list.slice(1).map(toolName).find((w) => TOOLS.has(w));
      if (hit) return `${hit} takes compiled classes apart`;
    }
    if (['gradle', 'gradlew', 'mvn', 'mvnw'].includes(first)) {
      const hit = list.slice(1).find((w) => TASKS.test(w.replace(/^["']|["']$/g, '')));
      if (hit) return `The build task ${hit} decompiles the engine`;
    }
  }
  return null;
}

const inside = (file, dir) => {
  const norm = (p) => p.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase();
  return norm(file) === norm(dir) || norm(file).startsWith(`${norm(dir)}/`);
};

export function check(input, places) {
  const name = input.tool_name || '';
  const t = input.tool_input || {};
  if (name === 'Bash' || name === 'PowerShell') return typeof t.command === 'string' ? checkCommand(t.command) : null;
  const file = t.file_path || t.path || t.notebook_path || '';
  if (SOURCE.test(file)) return 'It touches Hytale engine source, which Orbo leaves alone';
  if (['Write', 'Edit', 'NotebookEdit'].includes(name) && file) {
    if (places.game && inside(file, places.game)) return 'It would change the installed game. Put changes in your own mod';
    if (inside(file, places.data)) return 'That folder belongs to orbo. Use orbo sync to change it';
  }
  return null;
}

export function guard(raw) {
  const input = JSON.parse(raw);
  const install = hytaleInstall();
  const reason = check(input, { game: install.found ? install.game : null, data: dataDir() });
  return reason && `Blocked by Orbo: ${reason}. Hytale's EULA does not allow decompiling, disassembling or sharing game files. To look something up, use the orbo api and asset tools. See TERMS.md in the plugin.`;
}
