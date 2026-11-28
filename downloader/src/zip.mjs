// Minimaler ZIP-Schreiber (STORE, ohne Kompression – Medien sind schon komprimiert).
// Größen und CRC stehen im lokalen Header → ideal für streamendes Entpacken in der App.
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import * as zlib from 'node:zlib';

let TABLE;
function crc32js(buf, crc = 0) {
  if (!TABLE) {
    TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; TABLE[i] = c >>> 0; }
  }
  crc = ~crc >>> 0;
  for (let i = 0; i < buf.length; i++) crc = TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}
const crc32 = typeof zlib.crc32 === 'function' ? (b, c = 0) => zlib.crc32(b, c) : crc32js;

function fileCrc(path) {
  return new Promise((res, rej) => {
    let c = 0;
    createReadStream(path, { highWaterMark: 1 << 20 }).on('data', (d) => { c = crc32(d, c); }).on('end', () => res(c >>> 0)).on('error', rej);
  });
}

function dosTime(d = new Date()) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export class ZipWriter {
  constructor(path) {
    this.out = createWriteStream(path);
    this.offset = 0;
    this.entries = [];
  }
  _write(buf) {
    this.offset += buf.length;
    return new Promise((res, rej) => { this.out.write(buf, (e) => (e ? rej(e) : res())); });
  }
  _header(name, crc, size) {
    const n = Buffer.from(name, 'utf8');
    const { time, date } = dosTime();
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(size, 18); h.writeUInt32LE(size, 22);
    h.writeUInt16LE(n.length, 26); h.writeUInt16LE(0, 28);
    return { h, n, time, date };
  }
  async addBuffer(name, buf) {
    const crc = crc32(buf) >>> 0;
    const { h, n, time, date } = this._header(name, crc, buf.length);
    this.entries.push({ n, crc, size: buf.length, offset: this.offset, time, date });
    await this._write(Buffer.concat([h, n]));
    await this._write(buf);
  }
  async addFile(name, path) {
    const size = statSync(path).size;
    if (size >= 0xffffffff) throw new Error('Datei zu groß für ZIP ohne Zip64: ' + path);
    const crc = await fileCrc(path);
    const { h, n, time, date } = this._header(name, crc, size);
    this.entries.push({ n, crc, size, offset: this.offset, time, date });
    await this._write(Buffer.concat([h, n]));
    for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 })) await this._write(chunk);
  }
  async close() {
    const cdStart = this.offset;
    for (const e of this.entries) {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
      c.writeUInt16LE(e.time, 12); c.writeUInt16LE(e.date, 14); c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.size, 20); c.writeUInt32LE(e.size, 24);
      c.writeUInt16LE(e.n.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
      c.writeUInt32LE(0, 38); c.writeUInt32LE(e.offset, 42);
      await this._write(Buffer.concat([c, e.n]));
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
    end.writeUInt16LE(this.entries.length, 8); end.writeUInt16LE(this.entries.length, 10);
    end.writeUInt32LE(this.offset - cdStart, 12); end.writeUInt32LE(cdStart, 16); end.writeUInt16LE(0, 20);
    await this._write(end);
    await new Promise((res) => this.out.end(res));
  }
}
