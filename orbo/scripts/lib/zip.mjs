// Reads a zip in place. Nothing is unpacked to disk. Handles ZIP64, because Assets.zip holds more than 65,535 files.
import fs from 'node:fs';
import zlib from 'node:zlib';

const readAt = (fd, length, position) => {
  const buf = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const n = fs.readSync(fd, buf, got, length - got, position + got);
    if (n === 0) throw new Error('Unexpected end of zip file');
    got += n;
  }
  return buf;
};

export class Zip {
  constructor(file) {
    this.file = file;
    this.fd = fs.openSync(file, 'r');
    try { this.entries = this.#directory(); } catch (e) { this.close(); throw e; }
  }

  close() { if (this.fd !== null) { fs.closeSync(this.fd); this.fd = null; } }

  #directory() {
    const size = fs.fstatSync(this.fd).size;
    const tailLength = Math.min(size, 65557);
    const tail = readAt(this.fd, tailLength, size - tailLength);
    let end = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error(`${this.file} is not a zip file`);
    let count = tail.readUInt16LE(end + 10);
    let length = tail.readUInt32LE(end + 12);
    let offset = tail.readUInt32LE(end + 16);
    if (count === 0xffff || length === 0xffffffff || offset === 0xffffffff) {
      if (end < 20 || tail.readUInt32LE(end - 20) !== 0x07064b50) throw new Error('ZIP64 locator is missing');
      const big = readAt(this.fd, 56, Number(tail.readBigUInt64LE(end - 12)));
      if (big.readUInt32LE(0) !== 0x06064b50) throw new Error('ZIP64 record is missing');
      count = Number(big.readBigUInt64LE(32));
      length = Number(big.readBigUInt64LE(40));
      offset = Number(big.readBigUInt64LE(48));
    }
    const dir = readAt(this.fd, length, offset);
    const entries = new Map();
    for (let i = 0, p = 0; i < count; i++) {
      if (dir.readUInt32LE(p) !== 0x02014b50) throw new Error('Zip directory is damaged');
      const nameLen = dir.readUInt16LE(p + 28);
      const extraLen = dir.readUInt16LE(p + 30);
      const e = {
        name: dir.toString('utf8', p + 46, p + 46 + nameLen).replaceAll('\\', '/'),
        method: dir.readUInt16LE(p + 10), crc: dir.readUInt32LE(p + 16),
        packed: dir.readUInt32LE(p + 20), size: dir.readUInt32LE(p + 24), at: dir.readUInt32LE(p + 42),
      };
      for (let x = p + 46 + nameLen, stop = x + extraLen; x + 4 <= stop;) {
        const id = dir.readUInt16LE(x), len = dir.readUInt16LE(x + 2);
        if (id === 1) {
          let q = x + 4;
          for (const key of ['size', 'packed', 'at']) if (e[key] === 0xffffffff) { e[key] = Number(dir.readBigUInt64LE(q)); q += 8; }
        }
        x += 4 + len;
      }
      if (!e.name.endsWith('/')) entries.set(e.name, e);
      p += 46 + nameLen + extraLen + dir.readUInt16LE(p + 32);
    }
    return entries;
  }

  read(name) {
    const e = this.entries.get(name);
    if (!e) return null;
    const head = readAt(this.fd, 30, e.at);
    if (head.readUInt32LE(0) !== 0x04034b50) throw new Error(`Damaged entry: ${name}`);
    const raw = readAt(this.fd, e.packed, e.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28));
    if (e.method === 0) return raw;
    if (e.method === 8) return zlib.inflateRawSync(raw);
    throw new Error(`${name} uses zip method ${e.method}, which is not supported`);
  }
}

export function withZip(file, fn) {
  const zip = new Zip(file);
  try { return fn(zip); } finally { zip.close(); }
}
