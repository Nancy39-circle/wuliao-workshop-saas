// store-only ZIP（D13 平移）：PNG 本身已是压缩格式，DEFLATE 无增益；
// 仅本地文件头 + 中央目录 + EOCD + CRC32，UTF-8 文件名以 0x0800 声明。
// 与原 demo index.html 内实现保持算法一致，供服务端多页 PNG 导出使用。

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(u8: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export type ZipEntry = { name: string; data: Uint8Array };

type ZipItem = { name: Uint8Array; data: Uint8Array; crc: number; localOff: number };

export function makeZip(files: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const items: ZipItem[] = files.map((f) => ({ name: enc.encode(f.name), data: f.data, crc: crc32(f.data), localOff: 0 }));
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

  let total = 22;
  for (const it of items) total += 30 + it.name.length + it.data.length + 46 + it.name.length;
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  let off = 0;
  const central: (typeof items)[number][] = [];

  for (const it of items) {
    const localOff = off;
    dv.setUint32(off, 0x04034b50, true); off += 4;   // local file header
    dv.setUint16(off, 20, true); off += 2;            // version needed
    dv.setUint16(off, 0x0800, true); off += 2;        // flags: 文件名 UTF-8
    dv.setUint16(off, 0, true); off += 2;             // method: 0 = stored
    dv.setUint16(off, dosTime, true); off += 2;
    dv.setUint16(off, dosDate, true); off += 2;
    dv.setUint32(off, it.crc, true); off += 4;
    dv.setUint32(off, it.data.length, true); off += 4;
    dv.setUint32(off, it.data.length, true); off += 4;
    dv.setUint16(off, it.name.length, true); off += 2;
    dv.setUint16(off, 0, true); off += 2;             // extra len
    buf.set(it.name, off); off += it.name.length;
    buf.set(it.data, off); off += it.data.length;
    central.push({ ...it, localOff });
  }

  const cdStart = off;
  for (const c of central) {
    dv.setUint32(off, 0x02014b50, true); off += 4;    // central directory header
    dv.setUint16(off, 20, true); off += 2;            // version made by
    dv.setUint16(off, 20, true); off += 2;            // version needed
    dv.setUint16(off, 0x0800, true); off += 2;        // flags: UTF-8
    dv.setUint16(off, 0, true); off += 2;             // method
    dv.setUint16(off, dosTime, true); off += 2;
    dv.setUint16(off, dosDate, true); off += 2;
    dv.setUint32(off, c.crc, true); off += 4;
    dv.setUint32(off, c.data.length, true); off += 4;
    dv.setUint32(off, c.data.length, true); off += 4;
    dv.setUint16(off, c.name.length, true); off += 2;
    dv.setUint16(off, 0, true); off += 2;             // extra
    dv.setUint16(off, 0, true); off += 2;             // comment
    dv.setUint16(off, 0, true); off += 2;             // disk start
    dv.setUint16(off, 0, true); off += 2;             // internal attrs
    dv.setUint32(off, 0, true); off += 4;             // external attrs
    dv.setUint32(off, c.localOff, true); off += 4;    // local header offset
    buf.set(c.name, off); off += c.name.length;
  }

  const cdSize = off - cdStart;
  dv.setUint32(off, 0x06054b50, true); off += 4;      // end of central directory
  dv.setUint16(off, 0, true); off += 2;               // this disk
  dv.setUint16(off, 0, true); off += 2;               // cd start disk
  dv.setUint16(off, central.length, true); off += 2;  // entries this disk
  dv.setUint16(off, central.length, true); off += 2;  // total entries
  dv.setUint32(off, cdSize, true); off += 4;
  dv.setUint32(off, cdStart, true); off += 4;
  dv.setUint16(off, 0, true); off += 2;               // comment len
  return buf;
}
