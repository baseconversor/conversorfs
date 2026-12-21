/* XML ENGINE: parser com posições. Edita só o trecho alterado e preserva o resto byte a byte. */
(function (FS) {
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = s => s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n <= 0x10ffff ? String.fromCodePoint(n) : m; }
    return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m;
  });
  /* Em atributos o ">" é válido e fica literal (índices GIANTS como "0>1"). */
  const encode = (s, q) => { const x = String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return q === undefined ? x.replace(/>/g, '&gt;') : x.replace(q === "'" ? /'/g : /"/g, q === "'" ? '&apos;' : '&quot;'); };

  function parse(src) {
    const nodes = [], stack = []; let root = null, i = 0;
    const fail = (msg, at) => { throw new Error(`XML inválido: ${msg} (linha ${src.slice(0, at).split('\n').length})`); };
    const skipTo = (end, from) => { const j = src.indexOf(end, from); if (j < 0) fail(`faltando "${end}"`, from); return j + end.length; };
    while (i < src.length) {
      const lt = src.indexOf('<', i);
      const chunk = src.slice(i, lt < 0 ? src.length : lt);
      if (!stack.length && chunk.replace(/﻿/g, '').trim()) fail('texto fora do elemento raiz', i);
      if (lt < 0) break;
      if (src.startsWith('<!--', lt)) { i = skipTo('-->', lt + 4); continue; }
      if (src.startsWith('<![CDATA[', lt)) { i = skipTo(']]>', lt + 9); continue; }
      if (src.startsWith('<?', lt)) { i = skipTo('?>', lt + 2); continue; }
      if (src.startsWith('<!', lt)) { i = skipTo('>', lt + 2); continue; }
      if (src[lt + 1] === '/') {
        const end = skipTo('>', lt), name = src.slice(lt + 2, end - 1).trim(), n = stack.pop();
        if (!n || n.name !== name) fail(`fechamento </${name}> inesperado`, lt);
        n.closeStart = lt; n.end = end;
        if (!n.children.length) { const raw = src.slice(n.openEnd, lt); if (!raw.includes('<')) n.text = decode(raw); }
        i = end; continue;
      }
      const m = /^<([^\s\/>=<"']+)/.exec(src.slice(lt, lt + 300));
      if (!m) fail('tag malformada', lt);
      const n = { name: m[1], attrs: [], children: [], parent: stack[stack.length - 1] || null, start: lt, id: nodes.length, text: null };
      let p = lt + m[0].length;
      const attrRe = /\s*([^\s\/>=<"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
      for (;;) {
        attrRe.lastIndex = p; const a = attrRe.exec(src); if (!a) break;
        const q = a[2] !== undefined ? '"' : "'", raw = a[2] !== undefined ? a[2] : a[3];
        const vEnd = attrRe.lastIndex - 1;
        if (n.attrs.some(x => x.name === a[1])) fail(`atributo repetido "${a[1]}"`, p);
        n.attrs.push({ name: a[1], value: decode(raw), quote: q, vStart: vEnd - raw.length, vEnd });
        p = attrRe.lastIndex;
      }
      const close = /\s*(\/?)>/y; close.lastIndex = p; const c = close.exec(src);
      if (!c) fail(`tag <${n.name}> não terminada`, lt);
      n.selfClosing = c[1] === '/'; n.openEnd = close.lastIndex; n.slashAt = n.openEnd - (n.selfClosing ? 2 : 1);
      if (n.parent) n.parent.children.push(n); else if (root) fail('mais de um elemento raiz', lt); else root = n;
      nodes.push(n);
      if (n.selfClosing) n.end = n.openEnd; else stack.push(n);
      i = n.openEnd;
    }
    if (stack.length) fail(`<${stack[stack.length - 1].name}> sem fechamento`, stack[stack.length - 1].start);
    if (!root) fail('documento vazio', 0);
    return { src, root, nodes };
  }

  const attr = (n, name) => { const a = n.attrs.find(x => x.name === name); return a ? a.value : null; };
  const path = n => { const p = []; for (; n; n = n.parent) p.unshift(n.name); return p.join('/'); };

  /* changes: [{id, attr, value}] ou [{id, text:true, value}]. Retorna o novo código-fonte. */
  function apply(src, changes) {
    const doc = parse(src), edits = [];
    for (const c of changes) {
      const n = doc.nodes[c.id]; if (!n) throw new Error('Elemento XML não encontrado');
      if (c.text) {
        if (n.text === null || n.selfClosing) throw new Error(`<${n.name}> não possui texto editável`);
        edits.push([n.openEnd, n.closeStart, encode(c.value)]);
      } else {
        const a = n.attrs.find(x => x.name === c.attr);
        if (c.removeAttr) {
          if (!a) continue;
          const tag = src.slice(n.start, n.openEnd);
          const escaped = c.attr.replace(/[.*+?^${}()|[\]\\]/g, '\\      } else {
        const a = n.attrs.find(x => x.name === c.attr);
        if (a) edits.push([a.vStart, a.vEnd, encode(c.value, a.quote)]);
        else {
          if (!/^[A-Za-z_][\w.\-:]*$/.test(c.attr)) throw new Error('Nome de atributo inválido');
          edits.push([n.slashAt, n.slashAt, ` ${c.attr}="${encode(c.value, '"')}"`]);
        }
      }');
          const match = new RegExp('\\s+' + escaped + '\\s*=\\s*(?:"[^"]*"|\\x27[^\\x27]*\\x27)').exec(tag);
          if (!match) throw new Error('Não foi possível localizar o atributo ' + c.attr);
          edits.push([n.start + match.index, n.start + match.index + match[0].length, '']);
        } else if (a) edits.push([a.vStart, a.vEnd, encode(c.value, a.quote)]);
        else {
          if (!/^[A-Za-z_][\\w.\\-:]*$/.test(c.attr)) throw new Error('Nome de atributo inválido');
          edits.push([n.slashAt, n.slashAt, ` ${c.attr}="${encode(c.value, '"')}"`]);
        }
      }
    }
    edits.sort((a, b) => b[0] - a[0]);
    let out = src;
    for (const [s, e, t] of edits) out = out.slice(0, s) + t + out.slice(e);
    parse(out);
    return out;
  }

  function inferType(v) {
    if (/^(true|false)$/.test(v)) return 'bool';
    if (/^-?(\d+\.?\d*|\.\d+)([eE]-?\d+)?$/.test(v.trim())) return 'number';
    return 'text';
  }
  FS.xml = { parse, apply, attr, path, inferType };
})(globalThis.FS = globalThis.FS || {});
