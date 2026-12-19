/* ZIP ENGINE: abre o ZIP em memória. Os bytes originais nunca são alterados. */
(function (FS) {
  const LIMIT = 600 * 1024 * 1024;
  const norm = p => { const out = []; for (const s of String(p).replace(/\\/g, '/').split('/')) { if (!s || s === '.') continue; if (s === '..') { if (!out.length) return null; out.pop(); } else out.push(s); } return out.join('/'); };
  const dirname = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const basename = p => p.slice(p.lastIndexOf('/') + 1);
  const ext = p => { const b = basename(p), i = b.lastIndexOf('.'); return i < 0 ? '' : b.slice(i + 1).toLowerCase(); };

  async function open(bytes, name) {
    bytes = new Uint8Array(bytes);
    let zip;
    try { zip = await JSZip.loadAsync(bytes, { checkCRC32: true }); }
    catch (e) { throw new Error('ZIP corrompido, protegido por senha ou inválido: ' + e.message); }
    const entries = new Map(); let total = 0;
    for (const f of Object.values(zip.files)) {
      if (f.dir) continue;
      const original = f.unsafeOriginalName || f.name;
      if (original.startsWith('/') || norm(original) === null || norm(original) !== f.name) throw new Error('ZIP contém caminho inseguro ou irregular: ' + original);
      const size = (f._data && f._data.uncompressedSize) || 0;
      total += size; entries.set(f.name, { size, zf: f });
    }
    if (total > LIMIT) throw new Error('Conteúdo descompactado acima de 600 MB: grande demais para o navegador.');
    return new Workspace(name, bytes, entries);
  }

  class Workspace {
    constructor(name, original, entries) { this.name = name; this.original = original; this.entries = entries; this.changes = new Map(); this.deletes = new Set(); }
    list() { return [...new Set([...this.entries.keys(), ...this.changes.keys()])].filter(p => !this.deletes.has(p)).sort(); }
    has(p) { return !this.deletes.has(p) && (this.changes.has(p) || this.entries.has(p)); }
    size(p) { return this.changes.has(p) ? this.changes.get(p).length : this.entries.get(p).size; }
    async read(p) {
      if (this.deletes.has(p)) throw new Error('Arquivo removido da sessão: ' + p);\n      if (this.changes.has(p)) return this.changes.get(p);
      if (!this.entries.has(p)) throw new Error('Arquivo não encontrado no ZIP: ' + p);
      return this.entries.get(p).zf.async('uint8array');
    }
    async readOriginal(p) { return this.entries.has(p) ? this.entries.get(p).zf.async('uint8array') : null; }
    /* Texto UTF-8 estrito: outra codificação é recusada para não corromper acentos. */
    async text(p) {
      const b = await this.read(p);
      try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b); }
      catch { throw new Error(`${p}: não é texto UTF-8 (binário ou outra codificação)`); }
    }
    write(p, data) { const n = norm(p); if (!n) throw new Error('Caminho inválido: ' + p); this.deletes.delete(n); this.changes.set(n, typeof data === 'string' ? new TextEncoder().encode(data) : data); }\n    delete(p) { const n = norm(p); if (!n) throw new Error('Caminho inválido: ' + p); this.changes.delete(n); this.deletes.add(n); }
    revert(p) { this.changes.delete(p); this.deletes.delete(p); }
    async build(type = 'uint8array') {
      const zip = await JSZip.loadAsync(this.original.slice());
      for (const p of this.deletes) zip.remove(p);\n      for (const [p, data] of this.changes) {
        const old = zip.files[p];
        zip.file(p, data, { createFolders: false, date: old ? new Date() : undefined });
      }
      return zip.generateAsync({ type, compression: 'DEFLATE', compressionOptions: { level: 6 }, platform: 'UNIX' });
    }
  }
  FS.zip = { open, norm, dirname, basename, ext };
})(globalThis.FS = globalThis.FS || {});
