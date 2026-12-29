// Builds a stand-in engine jar, asset archive and mod. Everything here is written for these tests; no Hytale files are used.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

export const temp = (label) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `orbo ${label}-`)));

export function put(root, files) {
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(root, ...name.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body, null, 2));
  }
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

export function writeZip(file, files) {
  const parts = [], dir = [];
  let at = 0, count = 0;
  for (const [name, body] of files) {
    const raw = Buffer.from(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    const packed = raw.length > 40 ? zlib.deflateRawSync(raw) : raw;
    const n = Buffer.from(name), method = packed === raw ? 0 : 8;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(method, 8);
    head.writeUInt32LE(crc(raw), 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const d = Buffer.alloc(46);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 6); d.writeUInt16LE(method, 10);
    d.writeUInt32LE(crc(raw), 16); d.writeUInt32LE(packed.length, 20); d.writeUInt32LE(raw.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    parts.push(head, n, packed); dir.push(d, n);
    at += 30 + n.length + packed.length; count++;
  }
  const directory = Buffer.concat(dir);
  const end = [];
  if (count > 0xfffe) {
    const big = Buffer.alloc(56);
    big.writeUInt32LE(0x06064b50, 0); big.writeBigUInt64LE(44n, 4); big.writeBigUInt64LE(BigInt(count), 24); big.writeBigUInt64LE(BigInt(count), 32);
    big.writeBigUInt64LE(BigInt(directory.length), 40); big.writeBigUInt64LE(BigInt(at), 48);
    const loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(at + directory.length), 8); loc.writeUInt32LE(1, 16);
    end.push(big, loc);
  }
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Math.min(count, 0xffff), 8); eocd.writeUInt16LE(Math.min(count, 0xffff), 10);
  eocd.writeUInt32LE(directory.length, 12); eocd.writeUInt32LE(count > 0xfffe ? 0xffffffff : at, 16);
  fs.writeFileSync(file, Buffer.concat([...parts, directory, ...end, eocd]));
}

const JAVA = {
  'com/hypixel/hytale/server/core/plugin/PluginBase.java': `package com.hypixel.hytale.server.core.plugin;
    public abstract class PluginBase {
      protected PluginBase(String init) {}
      public TaskRegistry getTaskRegistry() { return null; }
      public <T extends Comparable<T>> java.util.Map<String, T> pick(Class<T> type, String... names) throws java.io.IOException { return null; }
      protected void setup() {}
      private void secret() {}
      void hidden() {}
      public static class Holder { public final int size = 1; }
    }`,
  'com/hypixel/hytale/server/core/plugin/JavaPlugin.java': `package com.hypixel.hytale.server.core.plugin;
    public class JavaPlugin extends PluginBase { public JavaPlugin(String init) { super(init); } }`,
  'com/hypixel/hytale/server/core/plugin/TaskRegistry.java': `package com.hypixel.hytale.server.core.plugin;
    public interface TaskRegistry { void schedule(Runnable task, long delay); void schedule(Runnable task, long delay, Object world); }`,
  'com/hypixel/hytale/server/core/HytaleServer.java': `package com.hypixel.hytale.server.core;
    public class HytaleServer { public static HytaleServer get() { return null; } @Deprecated(forRemoval = true) public void oldWay() {} @Deprecated public int older; }`,
  'com/hypixel/hytale/Main.java': `package com.hypixel.hytale;
    public class Main { public static void main(String[] a) throws Exception {
      var args = java.util.List.of(a);
      if (args.contains("--version")) { System.out.println("HytaleServer v0.8.3 (release)"); return; }
      if (args.contains("--generate-schema")) { java.nio.file.Files.createDirectories(java.nio.file.Path.of("Schema")); java.nio.file.Files.writeString(java.nio.file.Path.of("Schema", "Item.json"), "{}"); return; }
      System.exit(9); } }`,
  'com/hypixel/hytale/other/Holder.java': 'package com.hypixel.hytale.other; public class Holder {} class Inner {}',
};

const jdkTool = (name) => {
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  return process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', file) : file;
};
const must = (command, args, cwd) => {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${command} failed: ${r.error || r.stderr}`);
};

export function engineJarBytes() {
  const dir = temp('stub');
  put(dir, JAVA);
  must(jdkTool('javac'), ['-d', 'out', ...Object.keys(JAVA).map((n) => path.join(...n.split('/')))], dir);
  must(jdkTool('jar'), ['--create', '--file', 'server.jar', '--main-class', 'com.hypixel.hytale.Main', '-C', 'out', '.'], dir);
  const bytes = fs.readFileSync(path.join(dir, 'server.jar'));
  fs.rmSync(dir, { recursive: true, force: true });
  return bytes;
}

export const STAFF = { TranslationProperties: { Name: 'server.items.Staff_Frost.name' }, Parent: 'Template_Staff', Icon: 'Icons/ItemsGenerated/Staff_Frost.png', Interactions: { Primary: 'Root_Frost' } };

export function* gameFiles(filler = 0) {
  yield ['Server/Item/Items/Weapon/Staff_Frost.json', STAFF];
  yield ['Server/Item/Items/_Templates/Template_Staff.json', { Parent: 'Template_Weapon', MaxStack: 1, Note: 'a test file that is long enough to be compared by the terms check' }];
  yield ['Server/Item/Items/_Templates/Template_Weapon.json', { Quality: 'Common' }];
  yield ['Server/Item/RootInteractions/Root_Frost.json', { Interactions: ['Frost_Bolt', { Type: 'ApplyEffect', EffectId: 'Chill' }] }];
  yield ['Server/Entity/Effects/Chill.json', { Duration: 3 }];
  yield ['Server/Drops/Chill.json', { Container: { Item: { ItemId: 'Staff_Frost' } } }];
  yield ['Server/Particles/Frost.particlesystem', { Spawners: [{ SpawnerId: 'Frost_Core' }] }];
  yield ['Common/Icons/ItemsGenerated/Staff_Frost.png', Buffer.alloc(300, 7)];
  yield ['Server/Broken.json', '{ "Item": "Staff_Frost", }'];
  yield ['Server/Loop_A.json', { Parent: 'Loop_B' }];
  yield ['Server/Loop_B.json', { Parent: 'Loop_A' }];
  for (let i = 0; i < filler; i++) yield [`Common/Filler/f${i}.bin`, 'x'];
}

// A complete fake computer: a Hytale install, a mod and a private data folder.
export function world({ filler = 0, jar = engineJarBytes() } = {}) {
  const root = temp('world');
  const home = path.join(root, 'Hytale Home');
  const game = path.join(home, 'install', 'release', 'package', 'game', 'latest');
  fs.mkdirSync(path.join(game, 'Server'), { recursive: true });
  fs.writeFileSync(path.join(game, 'Server', 'HytaleServer.jar'), jar);
  writeZip(path.join(game, 'Assets.zip'), gameFiles(filler));
  const mod = path.join(root, 'my mod');
  put(mod, {
    'gradle.properties': '# pins\r\nhytale_version = 0.8.3\r\npatchline=release\r\n',
    'src/main/resources/Server/Item/Items/Staff_Moon.json': { Parent: 'Staff_Frost', Interactions: { Primary: 'Root_Frost' } },
  });
  return { root, home, game, mod, data: path.join(root, 'data'), jar, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}
