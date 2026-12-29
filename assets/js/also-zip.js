// Pure-JS zero-dependency PKZIP builder & reader (STORE method 0, UTF-8 filenames, CRC-32).
// Universal compatibility across Windows Explorer, macOS Finder, Android, iOS, 7-Zip, and Node.js.
const enc = new TextEncoder();
const dec = new TextDecoder("utf-8");

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(date = new Date()) {
  const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const yr = Math.max(1980, Math.min(2107, d.getFullYear()));
  const dosTime = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() >> 1) & 0x1F);
  const dosDate = (((yr - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);
  return { dosTime, dosDate };
}

function cleanZipPath(p, isDir = false) {
  let s = String(p || "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/");
  s = s.split("/").filter(seg => seg && seg !== "." && seg !== "..").join("/");
  if (!s) s = isDir ? "folder" : "file";
  if (isDir && !s.endsWith("/")) s += "/";
  return s;
}

// entries: [{ path: "dir/file.pdf", bytes: Uint8Array, isDir?: boolean, date?: Date }]
export function buildZip(entries = []) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const seen = new Set();

  for (const raw of (entries || [])) {
    if (!raw || !raw.path) continue;
    const isDir = !!raw.isDir || String(raw.path).endsWith("/");
    let name = cleanZipPath(raw.path, isDir);
    if (seen.has(name)) {
      if (isDir) continue;
      const dot = name.lastIndexOf(".");
      const stem = dot > name.lastIndexOf("/") ? name.slice(0, dot) : name;
      const ext = dot > name.lastIndexOf("/") ? name.slice(dot) : "";
      let k = 2;
      while (seen.has(`${stem} (${k})${ext}`)) k++;
      name = `${stem} (${k})${ext}`;
    }
    seen.add(name);
    const nameBytes = enc.encode(name);
    const data = isDir ? new Uint8Array(0) : (raw.bytes instanceof Uint8Array ? raw.bytes : new Uint8Array(raw.bytes || 0));
    const crc = crc32(data);
    const { dosTime, dosDate } = dosDateTime(raw.date);
    const flags = 0x0800; // UTF-8 filename

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, flags, true);
    lv.setUint16(8, 0, true); // method 0: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, flags, true);
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, isDir ? 0x10 : 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    locals.push(lh, data);
    centrals.push(ch);
    offset += lh.length + data.length;
  }

  let cdSize = 0;
  for (const c of centrals) cdSize += c.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const out = new Uint8Array(offset + cdSize + 22);
  let pos = 0;
  for (const part of locals) { out.set(part, pos); pos += part.length; }
  for (const part of centrals) { out.set(part, pos); pos += part.length; }
  out.set(eocd, pos);
  return out;
}

// Extracts entries from a STORE-method ZIP built by buildZip. Returns [{ path, isDir, bytes }].
export function extractZip(zipBytes) {
  const buf = zipBytes instanceof Uint8Array ? zipBytes : new Uint8Array(zipBytes || 0);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // Locate EOCD
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
  }
  if (eocdPos < 0) throw new Error("Invalid ZIP archive.");
  const count = view.getUint16(eocdPos + 10, true);
  let cdPos = view.getUint32(eocdPos + 16, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (cdPos + 46 > buf.length || view.getUint32(cdPos, true) !== 0x02014b50) break;
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const cmtLen = view.getUint16(cdPos + 32, true);
    const localOff = view.getUint32(cdPos + 42, true);
    const path = dec.decode(buf.subarray(cdPos + 46, cdPos + 46 + nameLen));
    cdPos += 46 + nameLen + extraLen + cmtLen;
    if (method !== 0) continue; // STORE only
    const isDir = path.endsWith("/");
    if (isDir) { out.push({ path, isDir: true, bytes: new Uint8Array(0) }); continue; }
    if (localOff + 30 > buf.length || view.getUint32(localOff, true) !== 0x04034b50) continue;
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    out.push({ path, isDir: false, bytes: buf.slice(dataStart, dataStart + compSize) });
  }
  return out;
}
