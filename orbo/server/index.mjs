// A small MCP server over standard input and output, with no dependencies. Same functions as the orbo command.
import readline from 'node:readline';
import { main } from '../scripts/orbo.mjs';
import { SetupError } from '../scripts/lib/env.mjs';

const text = (description) => ({ type: 'string', description });
const tool = (name, description, properties, required, argv, readOnly = true) => ({
  spec: { name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { readOnlyHint: readOnly, destructiveHint: false } }, argv,
});
const flag = (name, v) => (v === undefined ? [] : [`--${name}=${v}`]);

export const tools = [
  tool('api', 'Check that a Hytale server class, method, field or constructor exists in the pinned engine version, and get its exact signature. Use before writing any com.hypixel.hytale code. Says NOT FOUND when it does not exist.',
    { symbol: text('Class or Class#member, for example PluginBase#getTaskRegistry'), all: { type: 'boolean', description: 'Include inherited members' } }, ['symbol'], (a) => ['api', a.symbol, ...(a.all ? ['--all'] : [])]),
  tool('asset_find', 'Search Hytale game assets and the current mod by name: items, blocks, particles, sounds, models, NPC roles, icons.',
    { words: text('Name or words to look for'), type: text('Optional folder filter, for example Item/Items or Particles'), limit: { type: 'number' } }, ['words'], (a) => ['asset', 'find', a.words, ...flag('type', a.type), ...flag('limit', a.limit)]),
  tool('asset_show', 'Read one Hytale asset file and see which parents it inherits from. Use the closest vanilla asset as a reference, never as a file to copy.',
    { asset: text('Asset name or full path'), max: { type: 'number', description: 'Characters to show' } }, ['asset'], (a) => ['asset', 'show', a.asset, ...flag('max', a.max)]),
  tool('asset_refs', 'List every asset that uses a given asset name or Common file.', { asset: text('Asset name, or a path under Common'), limit: { type: 'number' } }, ['asset'], (a) => ['asset', 'refs', a.asset, ...flag('limit', a.limit)]),
  tool('terms', 'Check a mod folder or jar for copied game files, bundled server classes and decompilers.', { target: text('Folder or jar. Defaults to the current mod') }, [], (a) => ['terms', ...(a.target ? [a.target] : [])]),
  tool('doctor', 'Check that Claude Code, Node, Java, Git, Gradle, Hytale, Blockbench, its two plugins and the MCP servers are installed at their minimum versions, then check this mod. Gives a fix for each problem.', { for: { type: 'string', enum: ['code', 'models'], description: 'Leave out to check everything' } }, [], (a) => ['doctor', ...(a.for ? ['--for', a.for] : [])]),
  tool('sync', 'Download the official Hytale server jar for one version from Hytale\'s own Maven. Use when a lookup says the engine has not been synced.',
    { engine: text('Exact version such as 0.8.3, or latest. Defaults to the version pinned by the mod') }, [], (a) => ['sync', ...flag('engine', a.engine)], false),
];

export async function handle(msg) {
  const { id, method, params = {} } = msg;
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (id === undefined || id === null) return null;
  if (method === 'initialize') {
    return reply({ protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'orbo', version: '0.3.0' },
      instructions: 'Looks up Hytale engine classes and game assets in one pinned version. Use api before writing any com.hypixel.hytale code, and asset_find before naming a vanilla asset.' });
  }
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({ tools: tools.map((t) => t.spec) });
  if (method === 'tools/call') {
    const t = tools.find((x) => x.spec.name === params.name);
    if (!t) return fail(-32602, `Unknown tool: ${params.name}`);
    const args = params.arguments || {};
    const missing = t.spec.inputSchema.required.filter((k) => typeof args[k] !== 'string' || !args[k].trim());
    if (missing.length) return reply({ content: [{ type: 'text', text: `Missing: ${missing.join(', ')}` }], isError: true });
    const lines = [];
    try {
      const code = await main(t.argv(args), (s) => lines.push(s), (s) => lines.push(s));
      return reply({ content: [{ type: 'text', text: lines.join('\n') }], isError: code > 1 });
    } catch (e) {
      const fix = e instanceof SetupError ? `\n-> ${e.fix}` : '';
      return reply({ content: [{ type: 'text', text: `COULD NOT CHECK: ${e.message}${fix}\nThis is not the same as "not found".` }], isError: true });
    }
  }
  return fail(-32601, `Unknown method: ${method}`);
}

if (process.argv[1]?.endsWith('index.mjs')) {
  if (process.env.CLAUDE_PROJECT_DIR) { try { process.chdir(process.env.CLAUDE_PROJECT_DIR); } catch { /* stay where we are */ } }
  const input = readline.createInterface({ input: process.stdin });
  let queue = Promise.resolve();
  input.on('line', (line) => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      let msg;
      try { msg = JSON.parse(line); } catch { process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not valid JSON' } })}\n`); return; }
      const out = await handle(msg);
      if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
    }).catch((e) => process.stderr.write(`${e.stack}\n`));
  });
}
