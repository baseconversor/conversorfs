/* ======================================================================
   CONVERSOR FS - MOTOR FS22 -> FS19   (somente o motor, sem interface)
   Arquivo unico, sem DOM. Requer: JSZip (global) e, no navegador, DOMParser/XMLSerializer.
   Uso:
     const r = await ConversionEngine.convertToFS19(file, { descVersion: 44 }, p => console.log(p));
     r.report  -> [['ok'|'inf'|'warn'|'err', 'mensagem'], ...]
     r.zip     -> JSZip com o mod convertido  (await r.zip.generateAsync({type:'blob'}))
   Outras chamadas: ConversionEngine.analyze(file, {deep:true}) / verify(zip) / compare(a,b)
   Troca de rodas (opcional): ConversionEngine.addPostProcessor(FS22WheelAuto.apply)
   Opcoes (perfil FS19 em ConversionEngine.FS19_PROFILE): descVersion, keepDDS, fs19Struct,
     convertShapes (todos os .shapes v6/v7 -> v5), convertPlaceables, addShader, autoWheelSwap.
   ====================================================================== */
/* ===== js/lib/pathUtils.js ===== */
/* ======================================================================
   PathUtils — utilidades de caminho usadas pelos módulos de análise.
   Os caminhos de um ZIP usam "/" ; mods feitos no Windows costumam citar
   arquivos com "\" dentro dos XML, e o jogo aceita os dois.
   ====================================================================== */
const PathUtils = (() => {
  /* troca "\" por "/", remove "./" inicial e barras duplicadas (não altera maiúsculas) */
  function normalize(p){
    return String(p == null ? '' : p).trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^(\.\/)+/, '');
  }
  const lower = p => normalize(p).toLowerCase();

  /* junta uma pasta (já normalizada, relativa à raiz do mod) e um caminho relativo,
     resolvendo "." e "..". Devolve null se o caminho "sai" da raiz do mod. */
  function join(dir, rel){
    const st = [];
    const parts = (dir ? normalize(dir).split('/') : []).concat(normalize(rel).split('/'));
    for (const q of parts){
      if (q === '' || q === '.') continue;
      if (q === '..'){ if (!st.length) return null; st.pop(); }
      else st.push(q);
    }
    return st.join('/');
  }

  function dirname(p){ p = normalize(p); const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
  function basename(p){ p = normalize(p); return p.slice(p.lastIndexOf('/') + 1); }
  function extname(p){
    const b = basename(p), i = b.lastIndexOf('.');
    return i <= 0 ? '' : b.slice(i + 1).toLowerCase();
  }
  /* "textures/a.dds" -> "textures/a" (usado para parear .dds ↔ .png) */
  function stripExt(p){
    p = normalize(p); const b = basename(p), i = b.lastIndexOf('.');
    return i <= 0 ? p : p.slice(0, p.length - (b.length - i));
  }

  /* referências ao conteúdo do jogo base: $data/... e $dataS/... */
  const isGameData = p => /^\$data[s]?\//i.test(normalize(p));
  /* referências a outros mods ($moddir$) ou URLs: não podem ser verificadas dentro do ZIP */
  const isExternal = p => /^\$moddir\$/i.test(p) || /^[a-z][a-z0-9+.-]*:\/\//i.test(p);

  /* ---- classificação por extensão ---- */
  const TYPES = {
    xml: ['xml'], i3d: ['i3d'], shapes: ['shapes'], dds: ['dds'],
    image: ['png', 'jpg', 'jpeg', 'tga', 'bmp', 'gif', 'tif', 'tiff', 'webp'],
    audio: ['ogg', 'wav', 'mp3', 'flac', 'aac'],
    lua: ['lua'],
    executable: ['exe', 'bat', 'cmd', 'com', 'dll', 'msi', 'scr', 'sh', 'jar', 'vbs', 'ps1', 'apk', 'app'],
    archive: ['zip', 'rar', '7z', 'gz', 'tar'],
    text: ['txt', 'md', 'rtf', 'pdf', 'html', 'htm', 'ini', 'cfg', 'log', 'json', 'csv'],
    data: ['gdm', 'gls', 'anim', 'cache', 'dat', 'xsd']
  };
  const EXT2TYPE = {};
  for (const t in TYPES) for (const e of TYPES[t]) EXT2TYPE[e] = t;
  const typeOf = p => EXT2TYPE[extname(p)] || 'other';

  /* extensões que, num XML/i3d, indicam que o valor é um caminho de arquivo */
  const REF_EXT = /\.(png|dds|jpg|jpeg|tga|bmp|gif|ogg|wav|mp3|i3d|xml|lua|shapes|gdm|gls|anim|cache)$/i;

  function isJunk(p){
    p = normalize(p);
    return /(^|\/)__MACOSX(\/|$)/.test(p) || /(^|\/)\.DS_Store$/.test(p) || /(^|\/)Thumbs\.db$/i.test(p) ||
           /(^|\/)desktop\.ini$/i.test(p) || /(^|\/)\._[^\/]*$/.test(p);
  }

  function formatBytes(n){
    if (!(n >= 0)) return '—';
    if (n < 1024) return n + ' B';
    const u = ['KB', 'MB', 'GB', 'TB']; let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
    return n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2) + ' ' + u[i];
  }

  return {normalize, lower, join, dirname, basename, extname, stripExt, isGameData, isExternal, typeOf, REF_EXT, isJunk, formatBytes};
})();

/* ===== js/converters/shapesConverter.js ===== */
/* ======================================================================
   CONVERSOR DE .shapes  v6/v7 (FS22) -> v5 (FS19/FS20)
   Cifra e formato descobertos a partir do I3DShapesTool (Donkie, licença MIT):
   https://github.com/Donkie/I3DShapesTool  — a tabela KEYCONST abaixo vem de lá.
   Cada leitura do arquivo começa num bloco novo de 64 bytes do keystream.
   Diferença v7 -> v5 comprovada com o mesmo mod nas duas versões:
   o v7 grava 1 float extra por UV set ativo em cada entrada "extra" (subset); o v5 não.
   ====================================================================== */
const ShapesConverter = (() => {
  const KEYCONST_B64 = "4+Xk4+Tj4+Pj4+Lh4eHi4uLh4uHh4uHh4+Ti4eHi4eHi4t/e3t/f3uDg3+Dh4OHh4d3c4ODd397f4ODf39/f3t7d3N7g4N/f393e4N/d3t7g3d3e3N7c29vd3dvc3d3f3d3d297e3dzd3d3e3t3d3d3b3N7c397b3d3c3Nza2trl5OTk5OLj5ePk4uDh4uLh4OLh4uLh4eLj4uHh4eHg39/h4OHf4eTh4uHh4eLh4eLi39/e397c3uDf393g4d7f3d3f3uHg4d7b39/e397f4N7f3tzd393d3t7d3d7f3t3e3dzc3t/d3d3d3d3c3d7c29vc29vd3Nrb29zc29vb3eTk5OPi4+Tk4eDf4OPk4uHi4eHg4eTi4+Ph4OHg39/g4OHi4uLi4uHh4OHg4uLh4uHh3+Dh4uHg4uPh4N/k4N7e3d/h4eDe39/f3t3h4ODg3t7d3d3f4N7e3d3f4uDd3dzd3d3d3d3c3t3e3t3d39vd3d3b2tna29vb2tzc29rc5OTk4+Pk4+Xg3+Lj4+Lj4eHj4uLh4eDi4uPg4ODh4uHh39/h4uHg4+Lh3+Hi4N/f3+Hh4eLazsjK09zi4dLZ4uXi4d/d3N3g39/f3d7d3d7f293d3tzc3ODf3+Dg4N3d3t7d3d3b29vd393d3t3c3Nrd3t3a2drb29zd3d7d3d3l5OTk5OHi5OLh5OTl4uLh4uLh4ePi4uLj4uHi4uLh39/h3ODi4eLh4uLh4ODg4d/g4uDe1sS2nIJwZFZXWGePrNTn4+De4eHe4N/d3N3c397d3t7e3N3e39/f3dvc29vd3d7d3N7d39/e3Nra29nZ3d3c3dvd3t3c3dze3tzd3ebk5OTl5OLk4+Hk5OPi4uHj4+Tl4+Hj5OLi4uLh4+Hf4eHe3OHh4uDh4eHh3t/g4uLg3tvQv7OCWj8xKyIhHyc7T42+xtvf3N7g4OPk3t7g3t7d3N7d39/e3dzb297c293e3d3c3+De397c2dra2d3d3Nvc3Nrc3d3d29za2d3d5ePk5ePk5OXl4uTj4uLg4+Tl4+Dg4uPj4ePk4+Lg397g4N/d3OHh4eDg4OHg4N7e19DNv5BcPSgkIyMjJSUiHh4hLkp0nZNuZGNoiLHP0tLd4eDe293f3d7d3Nze3t7d3dza3N7e3N3d3Nvb3N3b3dzd3dzc3d3e3dzb2tna3tvk4uPi4eLi5OTg4+Pi4uPj4uXi3+Hi4+Li5OPj4uLi4eDh4eHc3eLi3+Dg397g4djHq3ZHMyYlIR8dHyEeHiEeGR0gJSovMislKCkrMj1KZ46ostfg3t3d3t3d3t/e3t7e3Nvd3t3d3dvb3N3e3tzd397d3N7e3t3c3Nzb3N3c2+Tj4+Hj5uTj4uHi4+Ti4uLg4uLi4ePl4uPi4uHi4uHf4OHi49/b4eHf4d/d2tvVy51VMCcnIiIeHBsYGRgZGhwcGxwdHB4gISIhISMmIyQnMUtXZKbc5d/e3d7g393d3d7d3N3c3tvc3d3c3t/e3N7d29zc3dva3Nzb29vc3tzc5eTj5OXj4uTi4+Li4eDi4+Lj4eLh4+Pg4uPi4N7e3t/i4+Hg4tzc4uLj4eTh0q5wMigpKiYjISAdHBkYFRUVGR0dGxwiHhwcHhsfIBwgIyImJistPGeq09nY2tve397d3d3f3Nvc29vd3d3e3t3e3dvb3dra3Nzb29zc3N3c3d3k5ePl5eLi4+Hj5OLg4uPi4+Ti4uPl4eDh4uLi4OLh4OLi3+Dh4Nng29bFk21WPS4qLiwoKCUkJSEhHh0bGxweHR4fIyQgICAfHx0dHBwdHB4iJC41OlF8q9DX29ve3t3d3d3c2t3e3d3d3Nvc3d3e3t3c3dzc3tzb3Nve3tvc3OXk4+Xm4+Tk4uLi4OHi3+Li4eLj4+Ph4OHi4uPi4+Hi4+Hf4eHg3d7Uj1Q0Ki0qKC0rJywvNDExLyghIiEgIiUgJSkwLiUkKSgkIR8cGxwdGRwgIywvOE1ftd3d3N3d3d3g3t3c3t/d397d3N3c3Nzc3Nze3N3e3dzc3Nzd3N3c5ebl5OPk5OHi5OLi4+Pi4uTi4ePi4uDf4uXj4uLg4OHg3t7f4d/Ok0UqIykrKSsvLSkwOkNERDk7OS8pKSkqLS4wNj87NS8tLCknJiMeHRwbGx8eIicvRWV4qN/g3t3e397d3t7g3dzc3dzd3Nvc3d7e3t7d3Nzc2tzd3d3d3dzl5ePi4+Xl5eTl5OXh4+Xj4+Pi4uHg4ePl4+Li4d/h3t7g4eHawHklGh8pKyorLi8xPEVNWFROTUdGQjs7PzpBQT1RT0E9OjMwLyolIiIjIyEeGxwfIiYoM0xQj9bc3N3d3dzc3t7d29ve3d3d3N7f3d3d29rb29zd29vc3t3c3Obm5eTl5uPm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3dWQOychHRwZISYvTnucpqeopaioqKirp6enp6Wkqa+usrOvr7GurKyqqainqaeko6KlpaKgoJ6cmpmbmpiWlJKTk5CRk5OQi4eFfmg2HRsgGBUYGFPP3dva2dva293c2tva3Nra297c3t/d4+Tk5OTi5ePk5OXl5eHh4eLi4eDh15I+JR8dHBskKjheiaKnpqakqKeqp6ipp6KkpKSkpKaqqqiqrayqqKimop+jpJ2fn6GkoZ+enZqclpeYl5KPkJCSk5WWk5KMioiCdEggGiEXExYaMazc2tna2tvb29vb2tzc29vc3d3e3t7l5ebl5eTi4+Tl5eXi3+Hh4OLi4uDgkjEkHRwZHSUqQWmSpailo6SkpqWjpqeno6Ojo6SkpKampqmppqmnqKempaSjoKCgnqCgnqCdnZiXmJaSkI6Pj5CQkJKSkI6Li4d+UygaIBoTFhgsi9vc2dvd29ra2tvc29va3NrZ2drb3OXl5+Tk4uPk5OPj4t/i4+Hk4+Ph4NN+MSEcHRsfJS5Lc5apqqWko6Kko6GjpaakoqCio6SioaOnqKmmp6ekoqWlpqOfoqKdnJybnZqUlJaXlI+Pjo+QkI+OkJCRjo6Ni4JgMxkeHBUYGySL3N7b2drW2dvb2Nna3Nvc2trc293d5OPj5uPi5OPi4+Pi4ePl4+Pi5OHg15Q1JB8eGxwkMVR/mqmnpKelo6SkpKOio6OioaSioaGdn6WkpKWmpqShpKKjo5+dn5yampaWlpKSlpWSkI6NkY6OkJGRlJONjY+Mh2s7HxscFxoaKZ7f3dra2tra29za3Nvb29zc3dzc3d7m5+Xj4+Tl4+Pk4eDj4uHg4uLh397WlUglIR4bGyM0WYSco6OkpKKioaOloqOjpKGioJudm5udnZ2goqKioaCioJ2fmpqal5aYlZWTkJSTkpCNjIyPko+Oj5OUk46JioyJcUMkGxoWGBsmoeDZ2dzc2tnZ2dnc3Nvc3Nzc2tnb2+Tj4uLj5OPj5eDe4OPg4ODg4d/f39GgQSgjHRsaIjVejJuipKajoaGgo6WkoqCioaako6WjqKqspaCbl5qgoJ6enp2XlZKOk5SWlZSUkY6Qj4uMjY6Sjo6QlJWRj4yMjIh1SSocGRYYHCqX4NrZ2trZ2dnY2tzd3dvd3drY2drb5OLi4+Xj5OTj4uDh4N/h5OPj4eLh3Zk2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srCtrqqkoaGgmZeZkouOkI6NiYqOoqurpJ2Xi391bnB0d3ZwY19dW1laXFtkbHFze4eIiIWDgoaFiItwQUppd3txqNPN0NDPz8/Q0tHS1NfW19nY19nb2eHj4uDg393f3t/e2t3d3d/c3d+nmod5dH+osKWUlp6hppufp6aoqK2vuru4trSuq62qoZublpSUkpOQi5OmrqqhmJWOgHhwc3x8fH17dnV0cXJ3dXx/gIWJi42MiIqFh4eIjHM/T2Jyenax1NHT0s7Q0tHS1NXW1dbY2dXV2NbV4uLi4t/f4ODf3t7e3d/f29ve36eckX1/hJynnpGRmp+onaKopqqprrC6vbm5uLGqqKaknp2enJOSlYyNm6iqpqGblI6GenBzfn6Ch4iFg4aHjI6Ojo2RkZCPkJGMi4eGhIiLkVVIW3V9eLPV0NLOzdHS0tLT1NXV1dbX2NbX1dXg4ODh3+Lf4d3d4N/e3tza293grZeipp99h6GYio+Xnqeopqaoqamvs7S3t7m3saSenJ6fnZ2WjIiKiJKir6ykoJuXk4t9bm90fYOJiIyNj42TmJqbnJaXlpCPj5GMi4iEh4iSfUxadn52tNPNzc7P0dLR0tPU19fY19fW1dXW2ODf3d/f4N7c3N/f4ODd3d3c2eK+g5iuood9mpOJkJidpqajpKepqq6sq7Kzsq6lmpqVlpybkouFhIaKl6GrrKGfn5uVi39yam5yeYaKi5KWlpWanaCfnZmWlJKNjIuJhoiJiIyYXl50fHi21M/Q0dDQ0dHT1dTX1tjW1tfX1NbY4eHf4N/e39/f4d/f3d3e3tvb3dGNgJ6fn5OYkoaOl5ykqKamqairqqioqKmqp6GampSTkId9goyMjpKYnKCnoJydmZSKgHlucnZweYGFjJCSlJmeoqOjnZKSlpKOi4SGh4SEiJBgW2x5errV0tLS0tLS09TS0tHT1dbX1tbW19jf4OHh397e4eDe3N3d3t7c293c3qKFkpKhoZaPhYuXnKKlo6iopqOjoqKio6SfnZqTjIR5dW2GmpudmZmVl52cmZiWkIeAfHZ6fXJtbniAhoqRmZ6hoqKhmpmZkpCOhYaHg4OEgl1daHp8vdTR0dLT1NHV1tLS0tPV19fZ2NjZ2eHi4eDf4ODf393c3d3d2tra3t/hvJecipmbk4qEjpmfoqGipaKgmpqcnaCfnJmUjYV9cnBwbJGhop+Vk4+TmZmSkpGMgn58eXuAfWlbZGlxe4WOlpufnJ2dnJePjIuHhIaBgIN1Ynp+f4DF0dDQz8/R09TT09PU1tnX19jX2dnY4OHh4OHg4N7f3t/f3dvb29ze39/XrZ+XoaKchoeUm6Ghn6WhnpiWlJWXmJWUkIqBdm5rbGxwj5GVkY2Nio6XmZWRj4d7d3Z1eYF+ZFJaW2JqdoOMkpKTl5aTkZCIiIOChX9+gHBvgo90g9HQz87P0M/U1NXS0tPV2dbX2NjY2Nfh4N/h4ODe3t3d397d3d3c3d7d3N+uoaWnrp6HiZmfoKKgn56ako+PkpKOjYmFf3JqY2FqcW2CiYeEf36Bh4mLiIKEe3Fta2lwd3heUFpXVV5seoaLi4qNkJGNjIaEgYWBfXp7foqJiG6X1tDOzs/S0dPU1dTT1dbW1tfX19TX1uDh4d/f3t7f3t3e3dzd3dvd3tra3Kahqq2vkIiSn5yem5uclpKMioyKiYeDf3ptXlpeZnF1cG1xaGRnbnBpcXNxdHRqYWJfY2ZoZldYYl5UU1xte4KGiIiHiYmGh4eAgH98d3iGjoOIdq3Uz9DOzs/Q0dPR09bV1dLV1tbX1dbX3+Hh393e3uHg3t/d29zc393e2tzdrKWtraV9iJihnJiXm5mQjIeIhoOBfXt0allNWGVtc3Z4cllAPD9AU2BmamRiZWNfVEY/PkdPVVxmaF9TT1lseHuChoOFhISDhH9+f311c3+EgoiCu9PP0M/QztHRz9HS1dXW1dTW2NfY1tbh4N/f4ODg3+Df3t/e3d7b293d3uC8oaihhniNl5+emZSZko6If4KCfXp3cWVXTlJaZWhyeHqDbE1FSD8zSWVmX1haWkI0Ly0yRVZdYGBmZmBUTlpsc3l+gYB9gICCf3+AfXB3hYmKhJDL0M7P0M/Pz9DP0tPT1NXX19fY2NfW2OHf3d/g4d/e3uDg3+Dc3N3c29zd3taijoJ9s4yYnp2VkpmNi46Df355dG1hUkdMWGNnaW11eX12WkpLUkxAUGBYUVJCNTk6O0NSYGViXmFhY2JTS1dmcXZ5d3l7e3+Af4F7a3+Oi4yJjMXQzc3P0NDQ0NLS0tLT09XX1dTX2NfY4eDg397g397g4d/d29vd3Nvd3dzb3tGvq9XMkJmXmZaQlYyGkYWAeXFsYFBCRFBgbGxpb3h8eHZmTEZLUVFLVk9HRUFDREVLUFlgY2JcWltcYVhPT1xpcnNzdHd4fn1+f3pke42NjIiEu9DOzc3PzdDQ0dPU1tXV1tjX19jX2Nfg4eDg39/f4ODe3d3b3t/c297d3d/d3uPj4seUnJiamJKSiYKSh4F4bmJTTk1PWGJrbm1veHx2c3RjVFRVT0tHQ0JFTU5PTllYYmBdXFhYVldVUlVPT2Frb3Fwc3Z5enmAeVxuhIeIiIXA0M7OztDS0tLS1dXX19jX19fY1tXX2uLh393g4N/e393d3t7d3d3d3d3e3Nrd3tzfypKcm5yZmJGIeI+KgnhnV1FWWllhZGVsdHd5eHpydndiW1lYUktIS09TUlVbYF1mZF5ZV1tcWFRRU0xFU2JpbW5zdHV1doCBlmFyenp4k9DS0dDP0NDS0dPS1NXX2NfY19ja2tra4eDd3d7g4ODh39/e3d7e293e3dvb3Nvb2t/Nk5mYmJeXlIlziIaBdmZSU15iZWRob3R1e3t/gXdzcXBlWVhbU1FZVlZWXWNkZmNqZl1gYWNcV1VQS0VIWWNqbnFycHN3fInUomdkZX3B0s7MzNDPz8/T1NPT1NbW2dfX2tra1tfg3d3e3d/f3+Hh3dze4N3d3t7b2Nzc2tvc3tGVlZiZmZmRiHeDioR7aFVVWVtaXmNuc3Z/gYSGhnx9e3BkXmBZWFlbXmJoZ2VnZnFyamJhX1pWU0xKRERYZWpsbnBvcnt8lNPXxLO2zNXQzs7P0NPR0tTT1dTT0tLW19nZ2NfX2eHg3t7h4+He3t7b3d3d29zb2dzd3dvb3Nze1ZaUlZaYmJWNfICMiH5qWlVXTU1TWmNvdn2CiIqMioeCfnZ0bmVnaGltcHFvcnBzdnNqYl9eWVROT01FS15qbm9vcXJ2enqn1c/T19fSz8/Rz8/S09LR0s/Q0dXU1dLT19fa2djY39/d3eHe3d/f3tzd3N3e29rd3d3c29zb2t7XmJaSkZOTlJF/d4SCenFkX1dNTUg/Q0tSWF5na3R+foOBfH+AfHl6enl0dHNsa2tmZV5cWVlXT0tQUFBXaWttbXNucnl6e7bVz9HPztDPzs/P0NHR0tDS0dTU1dXV09TY2dva2Njg4N7f4d7g4N/e3Nzd397d3d3e3Nza29vc2tykk5KRlJSQj4F2fX96dWxlXVdfYTIaGSE2RkdISVBUVFVVW19iZ2VcVFNPTUVEQD4/ODdEU1VQTlBUVmVzb2ptcW9zeXmAyNHP0M7Mzs7NztDPz8/P0dPT1NPT0tLW19bX1tbZ2OHg4OHh4N/f3d3b3t/e29/f393a3Nzb293d4KeRj4+SkZOOh3d8gX18dmdnamlzZzoaGTxhamRxYVVUSkZEQ0REQkA/PklLSF9XQy8iFhwoQk5WWFlodXdwbGxqbXR2d5nWz8/Nzs3Ozs7Q0M/Pz9DR09TR0tbX1tbY19na2NjY39/f3uDg393b3N3c3d3c3Nzb2trd3d3d3dzgqI6MjIyOkZKKfICBfYF/bGlydHZ3b0MiHlxsepWEfIx4gIF0XFJicHRmfXV4jnNaNSEbGTJbXl1aZXeBeG9raWxzdnh2qtPOz87P0c/MztLSz8/OztLS0tPW1tXX1tbW2NbX2Njh4N/e3t7f3tzc393d3t3d2drb3N7e3dze39+viYyLiYmLkIqEgoKBh4N1bnN8f317cFcuPjdhqFlxlZKhpJyJhpibj4CDbXqRb1gdEiY/ZGlkYmVvf4R4bWxqcHV2eHq7z83Pz8/Rz9DPz8/Qz87O0NLR1dfW09XW1tfZ19XX2ODg39/e3tzd39/g4ODd3Nvb29vc3dvb2t3c4LmGiYaGgoaNkYuFgoOHhXZzcn6BgH9/emlTNz1fPWiAgqWkmIyNmJmMfH1cW4xFLR0rSGdvamxqbHmGhnVrbW1vcHh2idDOz8/OztDP0dLQzc7Nz8/Rz9DU1NLS1tbW2dnY1tfY3+Dg4N3f39/e3t3f3tva3Nrb3d3e3Nrb29vhxIeFh4N/iIyNi4mFg4OBeXZyd32Agn57e3VqWkhFR0RQfIyFd3yNiHxZZ1xASCk2RlJobm9xb251fn99cW1tcG9tdXOm09DOztDPzsvMztDQz87S0dLQ0tHR0dXV1djX2NfY2Nfg39/f4N/f4N7e3d7d3d7d3t7e3t7b2t3b3N3UjYGGhn6Ei4OAhoSDhIJ+eHd5e4CCgX57e3R0eG1hXVpPRkZCTVZNV0pSTz5DUVVcaG1zdXFvbnh8fHRtam9xcHFwdb/RzczPzs3NzczOz87Q0NHR0NLT09LT1NfW19rY2Njc2uDg4eDg393e4N7c3N7f3uDg3t3a29rc29ze3d2ZgoOIgn6CiImKgn99e3d1eX58gIODgX+AfnZ0eH6AempjZVtaVVBYVldZXWFjX2lwcHJzamprc3JwbWdrb29vc22L0s/NzszNzs3Nzs7Ozs/Pzs/R0M/S1NXX19XX19fZ2drZ3d3d3t7g39/f393b39zd393e3Nvb2t7c3Nve36aHg4WEfH2AiYmDgX1+e3R3fH+CgYaEg4OBgH99e35+dm5raW1taW5wbWNcXmJqcHBzc3JrbHJzcGtqaWxvcG1ycK7Wz87OzM/Ozc7Pz87P0M7Nz8/Q0dTU1djX1tjX2drb19je393c4OLh3t7e3d3d293d29rc293c29zc3N3grIB+goB7foCFhoOBfH+BfHp6gYSDhYWDgn+Gh4F+enh2dHV2dXZraWZiYWJkam9xcnV0cW5vcXNwbGlsbHBwcG+Ay8/NztDOztDQ0tLPz8zNzM/P0NLT1dPT1dTW2NnZ2tfY2OHh4d/g3t/e3t7d3d7d3N3d29vd3d3c29zc2+GzhoV+e3p4en+Bg4WCgYN+d3uDg4WFh4OAfoKEf4B8enJ2d3d2dW9raWhqbXFvc3NzdHNwa3Fxb21sbmxsbW1yaqLWzc3Ozs3P0dPSzs3My83O0NHS0tPS1NXT09PT1djX1tfa4N/e39/d3d/e3t7e3d3d3d/d3d3e3dzc29rc4bmOiH99cnN2eHqBhIF/fX58gYKFh4eIhoOBgH18fXt1bWxsbG1qa2xqa291cHFwcnBxbmxka21sbGxvcG1oZmx2xtHOzdDOzs7Ozs3Mzs3Oz9DQ0tHQ0dLU1NTZ19bY2djX2tre397c393c397f3d7e3t3d3d7d293e3Nvf4eHlwZCIgH91cHN2fn+EhIJ5dH2AgomLiIWHioSDgIF7d3FoY2ltaGJjbGhkanFwcXV1dHRsbG5vb21vbG1sa2djZ6HXz83Q0M/Ozs3O0M7Mz9DS0tLQ1NLR09bV1NbV2dnZ2tna3N3g4N/e3t7g3t/c3Nze29vb3Nzb3d7b4di+n4WNmYeBfnZvcnV9e3+Dgnl3fX6GiI2Ni4uMhoWGfHZ1cWdkZGVoaGBkamlrcHJ0eHl6dmpoa2dqbm9taWhoZ2V/zdLOz9DPztDRz9HTz9DT0NDPz9LV1NLS1NTW1tbX2dnY2Nna4OHf397f3t3e393c3Nrb3dvc29vd29vIj2BVVX2eiYWDd2pwdnp+fn6BfoB7gIWJkZKQj46KiIiEgHpzcmtmZmdlY2RobHB1eHh6fHhzcGtlZmhwcW1qa2hnaLLWzc3Ozs7Oz8/Pzs/P0dHQ0M/P0NPR0tXU1NjW19bX2dfY19jg4ODf4N/f3d7d3N3c293e3d3b3dzcy4pKV15Vd6GLiIZ+cGtvdnt6fHx9fn58g4eMkZKSkI6QkIuJhX56fXZ0cW5vc3J1dnp6en99dXRxb25rZ2xsaGpqaGKNzsvMzszQ0NDOz9HPztDR0M7P0NLR0NDS1dTU1tbW1tjZ2NjZ2d3e3OHg3d3f3tvd3t3d3Nza3Nzb3tnBgFtbT0VqpIyKhYJ5b2dwdXRxcXF0dn2IioiQlJSSlZmUj5KSi4SJhIJ8fICCgXt7fn99fnlydXJvamlmaGZkaWlkcMfOyszMy83Oz8/Ozs7R0s/O0tHR0dHS0tXW1NTV1dfW19bZ2tva3d3d397d3N7f3dzc3d3d3dvd29rezrafTUpGQmCkiYqGfnpxaWxwb3FxbG5veYaLiI+SkZSXlo6Lio6Mh42Mh4GAhYKDgoKDgn59eHJwcG1paWhnZWVqZ2Kq1czMz8/Ny83My8/O0NDNzM7Q0dDU09PT0tPV1dXX19fY2Nrb29vf4eDf3+Df397g3dzd4ODf3d3b3t3DpsFWPj86YKWPiIiBeXdnZW1vbnBxbWtxfIWFjY+QlJaRjoqIiY2LhIeGgICFhH+AgYF+fH54c2tpaGlraGVlZmlkidXO0M/Pz87OzsvLztLT0s7Oz8/Q0dPS0NPU09TU1dnZ2Nna29vb2uHi4eDg4eDd3d/f3t/f3t7c29zf1LaiyYk/QD9xopWHh4WBeGlqaWlpbWtsamRvgImMi4uGiImNi4yMkouGhIOAhYKBfHl6eXh4eHVzbGRnZmdlYmNhYnfLz8vOzs/OztDPzczPz87Qz8/Qz9PT0NPV1NTV09XW19XW29rY19nb4N/d3d7f3t3d3N7e3trb3Nza3N7CqbOrwWE3SXycmYyIioF8cWNdYGNqZ1xgXWJ5g4J/g39/hYqLjI6MiYqIhomKgH15dndzdnR1dXBnXmJjYWVeXWJfrNbNzM3Ozs7Qz83Ozs7Ly83N0NLR0tDQ0tHS1NTT1dbV1djZ2tfY2dnf39/e393c39zb3N3c3dvb29vd0bOlu5nLmGFhfpWdjYuLgnt5alxhYGVpZ11aUWR6fHZ9e3uCiImMkYqEh4qEhYJ4dnJwb29wb3Jxa19XVF1eZV9bVnLNz83NzMvOzszKzM3OzcvO0dDT09LRz9DQ0NLT1dXV1tfY2dnX1tjY2uHf4N7e3d7e3d7e39zd3Nzd29m/p7aitqDFiY5yj6CLiIiHfnx0Z11bX2ZnYVxWVGx6eHZ2dnl7gYOFhH9/gH6BeXNzdWhmaWpzbWliVVhWW11gXFZWpNLJzMzOzMzKycvMzM7MzM/P0NDQz87Pz9LU1NPV1tfX2NbW2tnY2Nnb4N/i4N/e3t3e3tze3d3c2t7f1LCluZy/l8aioI6An5GIhIeEe3puYlleYWNoYVtOVW90cHRycHB4fXx9fnZydXt7dnNqZGVsa2pjX1FTVFdbWlxaWHTBzczKzc3MzczMzMzNzMzOz9HNy8/Q0tHS09LU1dPU1dXU19jZ2dna2tze4eHe3t7e3t3d3tzb3N7b3t3EpriktKG8ls2OuIyPlYqIhoKAfHhxX1xhYmhkW1dKV21wcXFxb3F3dXNybWxwcXNuaGNna2phW1xVUFJVWVtaWFlkl9LLzMvMysvOzc3N0NDOz8/R0M7Q0NHR0tPT1NLV1NTU1dXW1tja2tzc3ODg3d3d3t7d3d3e3t3e29zi0rOmvpbBlcWdtqyhu4WOioeFhYJ/eHRpXmFhYmJfXldNV2FpcG9oY2VlY2ZobXJpZGBhYWZoZF1TTVNQVVZXWFhXWnCKyc7Ly8vKy8zOzc7N0c7P0c/NztHR0NLR0dHR09XV1dXW1dXY2tnZ29va3t/h4N3e3N3d3d7e3t3b39zFp7mhupnBk8uNz4zGpXWEhImGgIF6dHFmX2JeZGBfYFZPVV5lZmJeXmFcWWRrbWhiXltbXl9VUk1LU1NUU1RTVlxqd2SbzM7My8vM0M7LzszMzc3OzM3Q0M/Q0tPR0dPT1NXW1dfV2dva2NjX2Nng4d/f39/e39/d3t/c297by7imvpW/nb6csrKYz3ziinGChoSAfnZ3ampkYVthYV5gXlNNT1RYWldVVU5NUVFYVlJVS0tNS0ZHT1VYWFVQUllWXXVvK2u6zszMzMzOzcrMzczO0NDOz9HR0dLPztDQ0tLU19bX19nY2NfZ2dra3ODe3d3f393f397d3N3b3tnCqbSmtqbCmcmOypiyupXThYSDh4F+eHVtbGxkXV1dWV5fWVVTT0pMUVFQS0hKSUpJR0xGRUJBSU1XXFxZWlldW15sd249MX7Izc/OzM3Jys3Ozc3Ozc/Qz9DP0dDR0tHS1NXV1tfX2NfY2NjZ3t7e3Nve3dzg39zc3d7h4N7fyrafwJfLl8icu6ymvprDmL+nkJV/h397d3hwbGNiXV1cW1lYW1hXU09NTEtKRkdHSUhERkVDRUpTT1lXVVNbXV5eZXB/UVZGQZjSzc7NysrMzc3My83P0dDR0dHS09PS0tPU1dXW2dnY1tjY2Nvb3Nze3t/f3N7f3d3d3d3d29W+qqypsq60nsWU1I7OmbC7iOCGoJt7gn1+fXRuamlhW1hWVl1aWFdYWFVRUEtJRkhQSEhNSlBQT1JSVFZWV1pYV1xre3Y7VlFWV7TUyczKy8zMzMzOzc3Nz8/Q0NDS1NTT1NTW1tfY1tfY19na2tra2t7f39/e397d3Nzb29vbyL+iv5vMltGLy6OrzIXigsarktyHr4l3gX16enRxa2BaVFNTWVNWV1xeV1tZWWBdWVhVVVNUWldUVVJSUldYVVtbZHKCZTVLX01zccfOy8vKy8zOztDOzM7O0NDQ0NLT1NXV1dTV1tXV19bW1dfc3Nva3t3e397d3t7e3d3c1sS7uauzrLKxo8eN147DsKDIkMmct62kuGx5goCAd3Bsa2FbV1xXUlRVW11VVl1jYmNiW1pcVVZXV1lYVllSVVpZYWNrdoZVN0d0RmKDktHLzczMzc7Pz8zNzdHQ0NDQ0tTS0dTV1tbX1tfV19jX2drb3Nve3t7e3d3e3+Dh2MW1oLyrx5nEl8yYxaapt6HDmMaeuLSY2IXArWR9gXx8dnNuZ2FaYlhXW1JUVlZaX15eXmBfW11aV1VWVlNaWFNYXmBkaHB7hUw5SmuAOHWKs9LMzMvLzc/OzM7P0NDT09HT1dLS1NbW1dfX2dfY2drZ2trc3N7e29vd3+De18awra6WqK++prqhubGmw5TRk8Osnd5/2pmb14PKl257fnp/eXFuaWRhXFdeVE9XWVlgYF5eWl1dXFxYVVVYXFpZXF9gZWtwcoB8Qz1QYpB5PoKbyczKysvLy8vNztHP0dLS0tXT0tXV1dXV1dfZ2trY2Nnc3d3e3t7c297f2Mm2q6ymp6eLvJ3JlMmI2I3JqKPZg+KYrcuH0JOwuKS9doN7eXx9fHNqa2djWllYVlhXWV9aWVpZWVxeXFRRUllcW1xhY2VsbHJ2g3A7QVZpfZ1oT4yz0MvLy8zMzM3O0NDRzdDS0NHS1NbT09fX2Nna2dra2tza2tve3dze3Mm7trO4m5OtpaO/n72ls7Cdz4bfkrbDk8qgwJ61pqDLfs+1cY53en17c25wb2xeVFxaWl5dXFhaW11eXFtaV1VYYV5gYWZkbWpvdnuHaDc/XG53m4BsX6DGzczOz83Oz9DPz87R0tTU0tPV1tTW1tjX1tbY2drc2dna2Q==";
  let KC = null;
  function kc(){
    if (KC) return KC;
    const bin = atob(KEYCONST_B64), u8 = new Uint8Array(bin.length);
    for (let i=0;i<bin.length;i++) u8[i] = bin.charCodeAt(i);
    const dv = new DataView(u8.buffer); KC = new Uint32Array(u8.length/4);
    for (let i=0;i<KC.length;i++) KC[i] = dv.getUint32(i*4, true);
    return KC;
  }
  const rol = (x,k)=>((x<<k)|(x>>>(32-k)))>>>0, ror = (x,k)=>((x>>>k)|(x<<(32-k)))>>>0;
  function keystream(seed, first, n){
    const K = kc(), out = new Uint8Array(n*64), dv = new DataView(out.buffer);
    const key = new Uint32Array(16), t = new Uint32Array(16);
    for (let i=0;i<16;i++) key[i] = K[(seed<<4)+i];
    const s1=(a2,a3,a4,a5)=>{ t[a4]^=rol((t[a3]+t[a2])>>>0,7); t[a5]^=rol((t[a4]+t[a2])>>>0,9); t[a3]^=rol((t[a4]+t[a5])>>>0,13); t[a2]^=ror((t[a3]+t[a5])>>>0,14); };
    const s2=(a2,a3,a4,a5)=>{ t[a4]^=rol((t[a3]+t[a2])>>>0,7); t[a5]^=rol((t[a3]+t[a4])>>>0,9); t[a2]^=rol((t[a4]+t[a5])>>>0,13); t[a3]^=ror((t[a5]+t[a2])>>>0,14); };
    for (let b=0;b<n;b++){
      const ctr = first+b;
      key[8] = ctr % 4294967296; key[9] = Math.floor(ctr/4294967296);
      t.set(key);
      for (let r=0;r<10;r++){ s1(0,12,4,8); s1(5,1,9,13); s1(10,6,14,2); s1(15,11,3,7); s2(3,0,1,2); s2(4,5,6,7); s1(10,9,11,8); s2(14,15,12,13); }
      for (let k=0;k<16;k++) dv.setUint32(b*64+k*4, (key[k]+t[k])>>>0, true);
    }
    return out;
  }
  // aplica o keystream em buf[off..off+len) como uma "leitura" única; devolve o próximo bloco
  function applyChunk(buf, off, len, seed, blk){
    const nb = Math.ceil(len/64); if (!nb) return blk;
    const ks = keystream(seed, blk, nb);
    for (let i=0;i<len;i++) buf[off+i] ^= ks[i];
    return blk+nb;
  }
  function decrypt(u8){
    const ver = u8[0], seed = u8[2];
    if (ver<4 || ver>7) throw new Error('shapes versão '+ver+' não suportada (só 4 a 7)');
    let pos = 4, blk = 0;
    const rd = n=>{ if (pos+n>u8.length) throw new Error('arquivo .shapes truncado/corrompido'); const c = u8.slice(pos,pos+n); blk = applyChunk(c,0,n,seed,blk); pos+=n; return c; };
    const i32 = ()=>{ const c = rd(4); return new DataView(c.buffer).getInt32(0,true); };
    const count = i32(); if (count<0 || count>1000000) throw new Error('falha ao descriptografar (contagem inválida)');
    const entities = [];
    for (let i=0;i<count;i++){ const type=i32(), size=i32(); if (size<0) throw new Error('tamanho inválido'); entities.push({type, data: rd(size)}); }
    if (pos !== u8.length) throw new Error('sobraram bytes no final do .shapes');
    return {ver, seed, entities};
  }
  function encrypt(ver, seed, entities){
    const parts = []; let blk = 0;
    parts.push(new Uint8Array([ver,0,seed,0]));
    const put = bytes=>{ const c = bytes.slice(); blk = applyChunk(c,0,c.length,seed,blk); parts.push(c); };
    const i32 = v=>{ const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0,v,true); return b; };
    put(i32(entities.length));
    for (const e of entities){ put(i32(e.type)); put(i32(e.data.length)); put(e.data); }
    const out = new Uint8Array(parts.reduce((a,p)=>a+p.length,0)); let o=0; for (const p of parts){ out.set(p,o); o+=p.length; }
    return out;
  }
  // shape (entidade tipo 1) v6/v7 -> v5: remove os floats extras de cada subset e realinha
  function shapeToV5(d){
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    let p = 0; const nl = dv.getInt32(p,true); p += 4+nl; p = (p+3)&~3; p += 4;      // nome (alinhado a 4) + id
    let q = p+16;                                                                    // bounding volume
    const corner=dv.getUint32(q,true), nextra=dv.getUint32(q+4,true), nv=dv.getUint32(q+8,true), opt=dv.getUint32(q+12,true); q += 16;
    const nuv = ((opt>>1)&1)+((opt>>2)&1)+((opt>>3)&1)+((opt>>4)&1);
    const chunks = [d.subarray(0,q)];
    for (let i=0;i<nextra;i++){ chunks.push(d.subarray(q,q+16)); q += 16+4*nuv; }
    const triBytes = corner*(nv>65536?4:2); chunks.push(d.subarray(q,q+triBytes)); q += triBytes;
    const restStart = (q+3)&~3;
    const len = chunks.reduce((a,c)=>a+c.length,0), pad = (4-(len%4))%4;
    chunks.push(new Uint8Array(pad)); chunks.push(d.subarray(restStart));
    const out = new Uint8Array(chunks.reduce((a,c)=>a+c.length,0)); let o=0; for (const c of chunks){ out.set(c,o); o+=c.length; }
    return out;
  }
  function convert(u8){
    const rep = [], ver = u8[0];
    if (ver<=5){ return {data:u8, converted:false, ver, rep:[['ok',`shapes v${ver}: já compatível com o FS20, copiado sem alterações`]]}; }
    const f = decrypt(u8);
    let n=0, other=0;
    const ents = f.entities.map(e=>{
      if (e.type===1){ n++; return {type:e.type, data: shapeToV5(e.data)}; }
      other++; return e;
    });
    rep.push(['ok',`shapes v${ver} → v5: ${n} shape(s) convertida(s) (floats extras de UV removidos, geometria intacta)`]);
    if (other) rep.push(['warn',`${other} entidade(s) de outro tipo (spline/navmesh) copiada(s) sem conversão — não verificadas`]);
    return {data: encrypt(5, f.seed, ents), converted:true, ver, rep};
  }
  return {convert, decrypt, encrypt, keystream};
})();

/* ===== js/converters/bc7.js ===== */
/* ---- BC7 (DX10 / DXGI 98,99): tabelas extraídas e conferidas bit a bit contra o decodificador do Pillow ---- */
const BC7 = (() => {
  const P2 = "0011001100110011000100010001000101110111011101110001001100110111000000010001001100110111011111110001001101111111000000010011011100000000000100110011011111111111000000010111111100000000000101110001011111111111000000001111111100001111111111110000000000001111000010001110111101110001000000000000000010001110011100110001000000110001000000000000100011001110000000001000110001110011001100010011000100010000000010001000110001100110011001100011011001101100000101111110100000001111111100000111000110001110001110011001110001010101010101010000111100001111010110100101101000110011110011000011110000111100010101011010101001101001011010010101101010100101011100111100111000010011110010000011001001001100001110111101110001101001100101100011110011000011011001101001100100000110011000000100111001000000001001110010000000000010011100100000010011100100011011001001001100110110110010010110001110011100001110011100011001101100110010010110001100111001011111101000000100011000111001110000111100110011001100111111000000100010111011100100010001110111", P3 = "0011001102212222000100112211222100002001221122110222002200110111000000001122112200110011002200220022002211111111001100112211221100000000111122220000111111112222000011112222222200120012001200120112011201120112012201220122012200110112112212220011200122002220000100110112112201110011200122000000112211221122002200220022111101110111022202220001000122212221000000110122012200001100221022100122012200110000001200121122222201101221122101100000011012211221002211021102002201100110200222220011012201220011000020002211222100000002112212220222002200120011001100120022022201200120012001200000111122220000012012012012012001202012120101200011220011220011001111222200001101010101222222220000000021212121002211220022112200220011002200110220122102201221010122222222010100002121212121210101010101012222022201110222011100021112000211120000211221122112022201110111022200021112111200020110011001102222000000002112211201100110222222220022001100110022002211221122002200000000000021120002000100020001022212220222122201012222222222220111201122012220";
  const A2 = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15], A3A = [3, 3, 15, 15, 8, 3, 15, 15, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 15, 3, 3, 6, 10, 5, 8, 8, 6, 8, 5, 15, 15, 8, 15, 3, 5, 6, 10, 8, 15, 15, 3, 15, 5, 15, 15, 15, 15, 3, 15, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 15, 12, 3, 3], A3B = [15, 8, 8, 3, 15, 15, 3, 8, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 3, 15, 8, 15, 8, 3, 15, 6, 10, 15, 15, 10, 8, 15, 3, 15, 10, 10, 8, 9, 10, 6, 15, 8, 15, 3, 6, 6, 8, 15, 3, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 3, 15, 15, 8];
  const W2=[0,21,43,64], W3=[0,9,18,27,37,46,55,64], W4=[0,4,9,13,17,21,26,30,34,38,43,47,51,55,60,64];
  // [subsets, partBits, rotBits, idxSelBits, colorBits, alphaBits, endpointPbit, sharedPbit, idxBits, idxBits2]
  const M = [[3,4,0,0,4,0,1,0,3,0],[2,6,0,0,6,0,0,1,3,0],[3,6,0,0,5,0,0,0,2,0],[2,6,0,0,7,0,1,0,2,0],
             [1,0,2,1,5,6,0,0,2,3],[1,0,2,0,7,8,0,0,2,2],[1,0,0,0,7,7,1,0,4,0],[2,6,0,0,5,5,1,0,2,0]];
  const wt = (bits, i) => bits===2 ? W2[i] : bits===3 ? W3[i] : W4[i];
  const lerp = (a,b,w) => ((64-w)*a + w*b + 32) >> 6;
  // decodifica 1 bloco (16 bytes em d[o..]) para px (16 pixels RGBA = 64 bytes)
  function block(d, o, px){
    let pos = 0;
    const rd = n => { let v=0; for (let i=0;i<n;i++){ v |= ((d[o+(pos>>3)]>>(pos&7))&1)<<i; pos++; } return v; };
    let mode = 0; while (mode<8 && !rd(1)) mode++;
    if (mode>=8){ px.fill(0); return; }
    const [ns,pb,rb,isb,cb,ab,epb,spb,ib,ib2] = M[mode];
    const part = rd(pb), rot = rd(rb), isel = rd(isb), ne = ns*2;
    const ep = []; for (let e=0;e<ne;e++) ep.push([0,0,0,255]);
    for (let c=0;c<3;c++) for (let e=0;e<ne;e++) ep[e][c] = rd(cb);
    if (ab) for (let e=0;e<ne;e++) ep[e][3] = rd(ab);
    const pbit = [];
    if (epb) for (let e=0;e<ne;e++) pbit.push(rd(1));
    else if (spb) for (let s=0;s<ns;s++){ const b = rd(1); pbit.push(b,b); }
    const hasP = epb || spb;
    const expand = (v, bits) => (v << (8-bits)) | (v >> (2*bits-8));
    for (let e=0;e<ne;e++){
      for (let c=0;c<3;c++){ let v = ep[e][c], bits = cb; if (hasP){ v = (v<<1)|pbit[e]; bits++; } ep[e][c] = expand(v, bits); }
      if (ab){ let v = ep[e][3], bits = ab; if (epb){ v = (v<<1)|pbit[e]; bits++; } ep[e][3] = expand(v, bits); }
    }
    const subsetOf = i => ns===1 ? 0 : ns===2 ? +P2[part*16+i] : +P3[part*16+i];
    const anchorOf = s => s===0 ? 0 : ns===2 ? A2[part] : (s===1 ? A3A[part] : A3B[part]);
    const isAnchor = i => { const s = subsetOf(i); return anchorOf(s) === i; };
    const idx = new Array(16), idx2 = new Array(16);
    for (let i=0;i<16;i++) idx[i] = rd(isAnchor(i) ? ib-1 : ib);
    if (ib2) for (let i=0;i<16;i++) idx2[i] = rd(i===0 ? ib2-1 : ib2);
    for (let i=0;i<16;i++){
      const s = subsetOf(i), e0 = ep[s*2], e1 = ep[s*2+1];
      let ci, cbits, ai, abits;
      if (!ib2){ ci = ai = idx[i]; cbits = abits = ib; }
      else if (mode===4 && isel){ ci = idx2[i]; cbits = ib2; ai = idx[i]; abits = ib; }
      else { ci = idx[i]; cbits = ib; ai = idx2[i]; abits = ib2; }
      const cw = wt(cbits, ci), aw = wt(abits, ai);
      let r = lerp(e0[0],e1[0],cw), g = lerp(e0[1],e1[1],cw), b = lerp(e0[2],e1[2],cw), a = ab ? lerp(e0[3],e1[3],aw) : 255, t;
      if (rot===1){ t=a; a=r; r=t; } else if (rot===2){ t=a; a=g; g=t; } else if (rot===3){ t=a; a=b; b=t; }
      px[i*4]=r; px[i*4+1]=g; px[i*4+2]=b; px[i*4+3]=a;
    }
  }
  return {block};
})();

/* ===== js/converters/fs22toFs20.js ===== */
/* ======================================================================
   MOTOR DE CONVERSÃO FS22 → FS20
   Regras extraídas da comparação do mesmo mod nas duas versões
   (Semeato PSM 112): modDesc, XML do veículo, i3d, texturas e shapes.
   ====================================================================== */

const FS22toFS20 = (() => {

  /* ---------- utilidades de texto/caminho ---------- */
  const dec = new TextDecoder('utf-8');
  const enc = new TextEncoder();
  function decodeText(input){
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (b[0]===0xEF && b[1]===0xBB && b[2]===0xBF) return new TextDecoder('utf-8').decode(b.subarray(3));
    if (b[0]===0xFF && b[1]===0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
    if (b[0]===0xFE && b[1]===0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
    const h = new TextDecoder('ascii').decode(b.subarray(0,512));
    const m = h.match(/<\\?xml[^>]*encoding\\s*=\\s*['\"]([^'\"]+)['\"]/i);
    if (m && /^(iso-8859-1|latin1|latin-1|windows-1252)$/i.test(m[1])) return new TextDecoder('iso-8859-1').decode(b);
    try { return new TextDecoder('utf-8',{fatal:true}).decode(b); } catch(e) { return new TextDecoder('iso-8859-1').decode(b); }
  }
  const stripBOM = s => s.replace(/^\uFEFF/, '');
  const norm = p => p.replace(/\\/g, '/').replace(/^\.\//, '');
  const low = p => norm(p).toLowerCase();
  const isData = p => /^\$data\//i.test(p);
  // Em atributos XML, ">" pode permanecer literal. Isso evita reescrever node="0>..." como node="0&gt;...".
  // "&" e "<" continuam escapados para manter o XML válido.
  const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const escA = s => esc(s).replace(/"/g,'&quot;');

  /* ---------- DDS (DXT1/DXT3/DXT5 e RGBA sem compressão) ---------- */
  function c565(v){ return [((v>>11)&31)*255/31|0, ((v>>5)&63)*255/63|0, (v&31)*255/31|0]; }

  function decodeColorBlock(d, o, out, ox, oy, W, H, forceOpaque, alphaFn){
    const c0 = d[o] | d[o+1]<<8, c1 = d[o+2] | d[o+3]<<8;
    const a = c565(c0), b = c565(c1);
    const pal = [[...a,255],[...b,255],null,null];
    if (c0 > c1 || forceOpaque){
      pal[2] = [(2*a[0]+b[0])/3|0,(2*a[1]+b[1])/3|0,(2*a[2]+b[2])/3|0,255];
      pal[3] = [(a[0]+2*b[0])/3|0,(a[1]+2*b[1])/3|0,(a[2]+2*b[2])/3|0,255];
    } else {
      pal[2] = [(a[0]+b[0])>>1,(a[1]+b[1])>>1,(a[2]+b[2])>>1,255];
      pal[3] = [0,0,0,0];
    }
    const bits = d[o+4] | d[o+5]<<8 | d[o+6]<<16 | d[o+7]<<24;
    for (let py=0; py<4; py++) for (let px=0; px<4; px++){
      const x = ox+px, y = oy+py; if (x>=W || y>=H) continue;
      const idx = (bits >>> (2*(py*4+px))) & 3;
      const c = pal[idx], p = (y*W+x)*4;
      out[p]=c[0]; out[p+1]=c[1]; out[p+2]=c[2];
      out[p+3] = alphaFn ? alphaFn(px,py) : c[3];
    }
  }

  function decodeDDS(buf){
    const d = new Uint8Array(buf), dv = new DataView(buf);
    if (dv.getUint32(0,true) !== 0x20534444) throw new Error('não é DDS');
    const H = dv.getUint32(12,true), W = dv.getUint32(16,true);
    const pfFlags = dv.getUint32(80,true), fourCC = dv.getUint32(84,true);
    const fcc = String.fromCharCode(fourCC&255,(fourCC>>8)&255,(fourCC>>16)&255,(fourCC>>24)&255);
    let off = 128, fmt = null;
    if (pfFlags & 4){                       // FOURCC
      if (fcc==='DXT1') fmt='BC1';
      else if (fcc==='DXT3') fmt='BC2';
      else if (fcc==='DXT5') fmt='BC3';
      else if (fcc==='DX10'){
        const dxgi = dv.getUint32(128,true); off = 148;
        fmt = {71:'BC1',72:'BC1',74:'BC2',75:'BC2',77:'BC3',78:'BC3',98:'BC7',99:'BC7'}[dxgi];
        if (!fmt) throw new Error('DDS DX10 formato DXGI '+dxgi+' ('+({80:'BC4',81:'BC4',83:'BC5',84:'BC5',95:'BC6H',96:'BC6H'}[dxgi]||'desconhecido')+') ainda não suportado');
      } else throw new Error('FourCC '+fcc+' não suportado');
    } else if (pfFlags & 0x40){              // RGB(A) sem compressão
      fmt = 'RAW';
    } else throw new Error('formato DDS desconhecido');

    const out = new Uint8ClampedArray(W*H*4);
    if (fmt === 'RAW'){
      const bpp = dv.getUint32(88,true)/8;
      const rm = dv.getUint32(92,true), gm = dv.getUint32(96,true), bm = dv.getUint32(100,true), am = dv.getUint32(104,true);
      const sh = m => { if(!m) return -1; let s=0; while(!((m>>>s)&1)) s++; return s; };
      const rs=sh(rm), gs=sh(gm), bs=sh(bm), as=sh(am);
      for (let i=0;i<W*H;i++){
        let v=0; for (let k=0;k<bpp;k++) v |= d[off+i*bpp+k] << (8*k); v>>>=0;
        out[i*4]=(v&rm)>>>rs; out[i*4+1]=(v&gm)>>>gs; out[i*4+2]=(v&bm)>>>bs; out[i*4+3]= as<0?255:(v&am)>>>as;
      }
      return {W,H,data:out};
    }
    const bw = Math.ceil(W/4), bh = Math.ceil(H/4), bsz = fmt==='BC1'?8:16;
    if (d.length < off + bw*bh*bsz) throw new Error('DDS truncado');
    const tmp7 = new Uint8Array(64);
    for (let by=0; by<bh; by++) for (let bx=0; bx<bw; bx++){
      const o = off + (by*bw+bx)*bsz;
      if (fmt==='BC1') decodeColorBlock(d,o,out,bx*4,by*4,W,H,false,null);
      else if (fmt==='BC7'){
        BC7.block(d, o, tmp7);
        for (let py=0; py<4; py++) for (let px=0; px<4; px++){
          const x = bx*4+px, y = by*4+py; if (x>=W || y>=H) continue;
          const p = (y*W+x)*4, q = (py*4+px)*4;
          out[p]=tmp7[q]; out[p+1]=tmp7[q+1]; out[p+2]=tmp7[q+2]; out[p+3]=tmp7[q+3];
        }
      }
      else if (fmt==='BC2'){
        decodeColorBlock(d,o+8,out,bx*4,by*4,W,H,true,(px,py)=>{
          const n = d[o + py*2 + (px>>1)]; return ((px&1)? n>>4 : n&15)*17; });
      } else {
        const a0=d[o], a1=d[o+1];
        const tab=[a0,a1]; 
        if (a0>a1) for(let i=1;i<=6;i++) tab.push(((7-i)*a0+i*a1)/7|0);
        else { for(let i=1;i<=4;i++) tab.push(((5-i)*a0+i*a1)/5|0); tab.push(0,255); }
        let lo = d[o+2]|d[o+3]<<8|d[o+4]<<16, hi = d[o+5]|d[o+6]<<8|d[o+7]<<16;
        const abits = []; // 16 índices de 3 bits
        for (let i=0;i<8;i++) abits.push((lo>>(3*i))&7);
        for (let i=0;i<8;i++) abits.push((hi>>(3*i))&7);
        decodeColorBlock(d,o+8,out,bx*4,by*4,W,H,true,(px,py)=>tab[abits[py*4+px]]);
      }
    }
    return {W,H,data:out};
  }

  function halve(img){
    const nw = Math.max(1, img.W>>1), nh = Math.max(1, img.H>>1);
    const o = new Uint8ClampedArray(nw*nh*4);
    for (let y=0;y<nh;y++) for (let x=0;x<nw;x++){
      const x0=Math.min(x*2,img.W-1), x1=Math.min(x*2+1,img.W-1);
      const y0=Math.min(y*2,img.H-1), y1=Math.min(y*2+1,img.H-1);
      for (let c=0;c<4;c++){
        o[(y*nw+x)*4+c] = (img.data[(y0*img.W+x0)*4+c]+img.data[(y0*img.W+x1)*4+c]+
                           img.data[(y1*img.W+x0)*4+c]+img.data[(y1*img.W+x1)*4+c]+2)>>2;
      }
    }
    return {W:nw,H:nh,data:o};
  }

  /* ---------- encoder PNG (sem canvas: não estraga RGB onde alpha=0) ---------- */
  const CRC_T = (()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  const crc32 = u8 => { let c=0xFFFFFFFF; for(let i=0;i<u8.length;i++) c=CRC_T[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; };
  async function zlib(u8){
    const cs = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(cs).arrayBuffer());
  }
  function chunk(type, data){
    const out = new Uint8Array(12+data.length), dv = new DataView(out.buffer);
    dv.setUint32(0,data.length); for(let i=0;i<4;i++) out[4+i]=type.charCodeAt(i);
    out.set(data,8); dv.setUint32(8+data.length, crc32(out.subarray(4,8+data.length))); return out;
  }
  async function encodePNG(img){
    const {W,H,data} = img;
    let opaque = true; for (let i=3;i<data.length;i+=4) if (data[i]!==255){opaque=false;break;}
    const bpp = opaque?3:4, raw = new Uint8Array((W*bpp+1)*H);
    for (let y=0;y<H;y++){
      raw[y*(W*bpp+1)] = 0;
      for (let x=0;x<W;x++){
        const s=(y*W+x)*4, d=y*(W*bpp+1)+1+x*bpp;
        raw[d]=data[s]; raw[d+1]=data[s+1]; raw[d+2]=data[s+2]; if(!opaque) raw[d+3]=data[s+3];
      }
    }
    const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
    dv.setUint32(0,W); dv.setUint32(4,H); ihdr[8]=8; ihdr[9]=opaque?2:6;
    const parts = [new Uint8Array([137,80,78,71,13,10,26,10]), chunk('IHDR',ihdr), chunk('IDAT',await zlib(raw)), chunk('IEND',new Uint8Array(0))];
    const out = new Uint8Array(parts.reduce((a,p)=>a+p.length,0)); let o=0; for(const p of parts){out.set(p,o);o+=p.length;}
    return out;
  }

  /* ---------- XML: parse, merge do comentário "Non converted", serializer ---------- */
  function parseXML(text){
    const doc = new DOMParser().parseFromString(stripBOM(text).replace(/^\s+/,''), 'application/xml');
    const err = doc.getElementsByTagName('parsererror')[0];
    if (err) throw new Error('XML inválido: '+err.textContent.split('\n')[0]);
    return doc;
  }
  const kids = el => Array.from(el.childNodes).filter(n=>n.nodeType===1);

  function serialize(doc, so){
    so = so || {};
    const attrs = el => Array.from(el.attributes)
      .filter(a=> so.keepXsi || (!/^xmlns(:|$)/.test(a.name) && !/^xsi:/.test(a.name)))
      .map(a=>` ${a.name}="${escA(a.value)}"`).join('');
    function ser(n, ind){
      const pad = '    '.repeat(ind);
      if (n.nodeType===8) return `${pad}<!--${n.data}-->\n`;
      const ch = Array.from(n.childNodes);
      const cd = so.keepCDATA ? ch.find(c=>c.nodeType===4) : null;
      if (cd && !ch.some(c=>c.nodeType===1)) return `${pad}<${n.tagName}${attrs(n)}><![CDATA[${cd.data}]]></${n.tagName}>\n`;
      const els = ch.filter(c=>c.nodeType===1 || c.nodeType===8);
      const txt = ch.filter(c=>c.nodeType===3||c.nodeType===4).map(c=>c.data).join('').trim();
      if (!els.length){
        return txt ? `${pad}<${n.tagName}${attrs(n)}>${esc(txt)}</${n.tagName}>\n`
                   : `${pad}<${n.tagName}${attrs(n)}/>\n`;
      }
      let s = `${pad}<${n.tagName}${attrs(n)}>\n`;
      if (txt) s += `${pad}    ${esc(txt)}\n`;
      for (const c of els) s += ser(c, ind+1);
      return s + `${pad}</${n.tagName}>\n`;
    }
    return '<?xml version="1.0" encoding="utf-8" standalone="no"?>\n' + ser(doc.documentElement,0);
  }

  // Candidatos para o merge do comentário (resolve o caso em que a posição sozinha erra)
  function candidates(tag, patchEl, list){
    if (tag==='speedRotatingPart' && patchEl.hasAttribute('ridgeMarkerAnim')){
      const c = list.filter(e=>e.getAttribute('onlyActiveWhenLowered')==='true');
      return c.length ? c : list;
    }
    if (tag==='workArea' && kids(patchEl).some(k=>k.tagName==='testArea'))
      return list.filter(e=>e.getAttribute('type')==='ridgemarker');
    return list;
  }

  function mergePatch(target, patch, rep, path){
    const pk = kids(patch);
    for (const p of pk){
      const tag = p.tagName;
      const k = pk.filter(e=>e.tagName===tag).indexOf(p);
      const list = candidates(tag, p, kids(target).filter(e=>e.tagName===tag));
      const t = list[k];
      if (!t){
        target.appendChild(p.cloneNode(true));
        rep.push(['inf', `  + restaurado de "Non converted": <${path}/${tag}>`]);
      } else {
        for (const a of Array.from(p.attributes)) if (!t.hasAttribute(a.name)) t.setAttribute(a.name, a.value);
        if (!kids(p).length && p.textContent.trim() && !t.textContent.trim()) t.textContent = p.textContent.trim();
        mergePatch(t, p, rep, path+'/'+tag);
      }
    }
  }

  // Lê comentários "Non converted elements..." e devolve [{node, doc}]
  function takeNonConverted(doc){
    const res = [];
    const walk = n => { for (const c of Array.from(n.childNodes)){
      if (c.nodeType===8 && /Non converted elements/i.test(c.data)){
        const body = c.data.replace(/^[^\n]*Non converted elements[^\n]*\n/i,'').replace(/<\?xml[^>]*\?>/,'').trim();
        try { res.push(parseXML(body)); } catch(e){ res.push(null); }
        n.removeChild(c);
      } else if (c.nodeType===1) walk(c);
    }};
    walk(doc); return res;
  }

  // Resolve uma referência de textura do jeito do jogo: relativa à PASTA DO ARQUIVO que a cita
  // (ex.: ../../Texturas/x.dds dentro de GUERRA/RollOn/RollOn.i3d), com a raiz do mod como alternativa.
  // Troca .dds por .png quando (a) o DDS vai ser convertido ou (b) o DDS não existe mas o PNG existe (reparo).
  function mkFix(ctx, fileRel){
    const lf = low(fileRel), dir = lf.includes('/') ? lf.replace(/\/[^\/]*$/,'') : '';
    const join = (d,v)=>{ const st=[]; for (const q of (d?d.split('/'):[]).concat(low(v).split('/'))){ if (q==='..') st.pop(); else if (q!=='.' && q!=='') st.push(q); } return st.join('/'); };
    return v => {
      if (isData(v) || !/\.dds$/i.test(v)) return v;
      const c = [join(dir,v), join('',v)];
      if (c.some(x=>ctx.conv.has(x))) return v.replace(/\.dds$/i,'.png');
      if (!c.some(x=>ctx.have.has(x)) && c.some(x=>ctx.have.has(x.replace(/\.dds$/,'.png')))) return v.replace(/\.dds$/i,'.png');
      return v;
    };
  }

  // Atualiza referências .dds -> .png em atributos e textos
  function fixRefsXML(doc, fixer){
    const fix = v => fixer(v);
    (function walk(n){
      if (n.nodeType===1){
        for (const a of Array.from(n.attributes)) if (/\.dds$/i.test(a.value)) a.value = fix(a.value);
        Array.from(n.childNodes).forEach(walk);
      } else if (n.nodeType===3||n.nodeType===4){ const t=n.data.trim(); if (/\.dds$/i.test(t)) n.data = n.data.replace(t, fix(t)); }
    })(doc.documentElement);
  }

  /* ---------- modDesc.xml ---------- */
  function convertModDesc(text, o, ctx, rep, storeRoots){
    const doc = parseXML(text), root = doc.documentElement;
    const old = root.getAttribute('descVersion');
    root.setAttribute('descVersion', String(o.descVersion));
    rep.push(['ok', `modDesc: descVersion ${old} → ${o.descVersion}`]);

    // CDATA -> texto puro (no modo "estrutura FS19" o CDATA é mantido, como no mod original do FS19)
    if (!o.fs19Struct) (function walk(n){ for (const c of Array.from(n.childNodes)){
      if (c.nodeType===4){ n.replaceChild(doc.createTextNode(c.data), c); } else if (c.nodeType===1) walk(c);
    }})(root);

    for (const m of takeNonConverted(doc)){
      if (!m){ rep.push(['warn','modDesc: bloco "Non converted" ilegível, ignorado']); continue; }
      mergePatch(root, m.documentElement, rep, 'modDesc');
      rep.push(['ok','modDesc: newcategory / extraSourceFiles restaurados do bloco "Non converted"']);
    }

    // storeItem: rootNode="vehicle"
    for (const si of Array.from(root.getElementsByTagName('storeItem'))){
      const f = si.getAttribute('xmlFilename'); if (f) storeRoots.push(norm(f));
    }
    fixRefsXML(doc, mkFix(ctx,'modDesc.xml'));
    return {doc, root};
  }

  /* ---------- XML do veículo ---------- */
  function convertVehicle(text, o, ctx, rep, fname){
    const doc = parseXML(text), root = doc.documentElement;
    if (root.tagName !== 'vehicle') return null;
    const R = (lvl,msg)=>rep.push([lvl,`${fname}: ${msg}`]);

    const F19 = !!o.fs19Struct;   // modo "estrutura XML igual à do FS19"
    // FS19 exige as configurações de rodas dentro de <vehicle><wheels>.
    // Migra estruturas legadas conhecidas sem reescrever atributos node="0>...".
    if (F19) {
      let wheelsRoot = kids(root).find(el => el.tagName === 'wheels');
      const legacyTags = ['wheelConfigurations', 'rimColor', 'hubColor', 'dynamicallyLoadedWheels', 'ackermannSteeringConfigurations'];
      const moved = [];
      if (!wheelsRoot && legacyTags.some(tag => kids(root).some(el => el.tagName === tag))) {
        wheelsRoot = doc.createElement('wheels');
        const first = kids(root).find(el => legacyTags.includes(el.tagName));
        root.insertBefore(wheelsRoot, first);
      }
      if (wheelsRoot) {
        for (const tag of legacyTags) {
          for (const el of kids(root).filter(node => node.tagName === tag)) {
            wheelsRoot.appendChild(el);
            moved.push(tag);
          }
        }
        // Nomes/atributos antigos documentados pela especialização Wheels do FS19.
        for (const wheel of Array.from(wheelsRoot.getElementsByTagName('wheel'))) {
          const physics = kids(wheel).find(node => node.tagName === 'physics');
          if (wheel.hasAttribute('repr')) {
            let physicsNode = physics;
            if (!physicsNode) { physicsNode = doc.createElement('physics'); wheel.insertBefore(physicsNode, wheel.firstChild); }
            if (!physicsNode.hasAttribute('repr')) physicsNode.setAttribute('repr', wheel.getAttribute('repr'));
            wheel.removeAttribute('repr');
            moved.push('wheel#repr → wheel.physics#repr');
          }
          if (wheel.hasAttribute('configIndex') && !wheel.hasAttribute('configId')) {
            wheel.setAttribute('configId', wheel.getAttribute('configIndex'));
            wheel.removeAttribute('configIndex');
            moved.push('wheel#configIndex → wheel#configId');
          }
          if (wheel.hasAttribute('steeringNode')) {
            let steering = kids(wheel).find(node => node.tagName === 'steering');
            if (!steering) { steering = doc.createElement('steering'); wheel.appendChild(steering); }
            if (!steering.hasAttribute('node')) steering.setAttribute('node', wheel.getAttribute('steeringNode'));
            wheel.removeAttribute('steeringNode');
            moved.push('wheel#steeringNode → wheel.steering#node');
          }
          for (const [oldName, newName] of [['hasTyreTracks','hasTireTracks'],['tyreTrackAtlasIndex','tireTrackAtlasIndex']]) {
            if (wheel.hasAttribute(oldName) && !wheel.hasAttribute(newName)) {
              wheel.setAttribute(newName, wheel.getAttribute(oldName));
              wheel.removeAttribute(oldName);
              moved.push('wheel#' + oldName + ' → #' + newName);
            }
          }
        }
        if (moved.length) R('ok', 'wheels: estrutura/atributos legados normalizados para FS19 — ' + [...new Set(moved)].join(', '));
        const configs = wheelsRoot.getElementsByTagName('wheelConfiguration');
        if (!configs.length) R('warn', 'wheels: seção <wheels> sem wheelConfiguration; confira se o veículo possui configuração de rodas válida no FS19.');
      }
    }


    // 1) cabeçalho xsi
    if (!F19 && root.hasAttribute('xsi:noNamespaceSchemaLocation')){ R('ok','removido schema xsi do FS22'); }

    // 2) storeData: nomes/descrições multilíngue -> texto simples (en, senão o primeiro idioma)
    for (const tag of ['name','description']){
      for (const n of Array.from(root.getElementsByTagName(tag))){
        if (F19) continue;   // FS19: mantém <name><en/><de/><br/>…</name> multilíngue
        if (n.parentNode.tagName!=='storeData') continue;
        const ks = kids(n); if (!ks.length) continue;
        const pick = ks.find(k=>k.tagName==='en') || ks[0];
        n.textContent = pick.textContent.trim();
        R('ok',`storeData/${tag}: multilíngue → texto simples ("${n.textContent}")`);
      }
    }

    // 3) fillUnit: unitTextOverride -> unit, fillTypes em minúsculas, unloading no início
    for (const fu of Array.from(root.getElementsByTagName('fillUnit'))){
      if (F19){
        // FS19: o fillUnit sempre tem unit; unitTextOverride (se existir) é mantido
        if (!fu.hasAttribute('unit') && (fu.hasAttribute('capacity') || fu.hasAttribute('fillTypes') || fu.hasAttribute('fillTypeCategories'))) fu.setAttribute('unit', fu.getAttribute('unitTextOverride') || '$l10n_unit_literShort');
      } else if (fu.hasAttribute('unitTextOverride')){ fu.setAttribute('unit', fu.getAttribute('unitTextOverride')); fu.removeAttribute('unitTextOverride'); }
      if (fu.hasAttribute('fillTypes')) fu.setAttribute('fillTypes', fu.getAttribute('fillTypes').toLowerCase());
    }
    for (const fus of Array.from(root.getElementsByTagName('fillUnits'))){
      const un = kids(fus).filter(k=>k.tagName==='unloading');
      const first = kids(fus).find(k=>k.tagName==='fillUnit');
      if (un.length && first) un.forEach(u=>fus.insertBefore(u, first));
    }
    R('ok', F19 ? 'fillUnit: unit garantido (unitTextOverride mantido), fillTypes em minúsculas, unloading reposicionado'
                : 'fillUnit: unitTextOverride→unit, fillTypes em minúsculas, unloading reposicionado');

    // 4) schemaOverlay
    for (const so of Array.from(root.getElementsByTagName('schemaOverlay'))){
      const name = so.getAttribute('name');
      if (F19){
        // FS19: <schemaOverlay attacherJointPosition="0 0" name="IMPLEMENT"/> (sem filhos default/turnedOn/selected)
        const d = kids(so).find(k=>k.tagName==='default');
        if (!name && d){
          so.setAttribute('name', (d.getAttribute('name')||'').replace(/^DEFAULT_/,''));
          kids(so).forEach(k=>so.removeChild(k));
          R('ok', `schemaOverlay → formato FS19 (name="${so.getAttribute('name')}")`);
        }
        continue;
      }
      if (name && !kids(so).length){
        const base = 'DEFAULT_'+name;
        so.removeAttribute('name');
        for (const [t,suf] of [['default',''],['turnedOn','_ON'],['selected','_SELECTED'],['turnedOnSelected','_SELECTED_ON']]){
          const e = doc.createElement(t); e.setAttribute('name', base+suf); so.appendChild(e);
        }
        R(name==='IMPLEMENT'?'ok':'warn', `schemaOverlay "${name}" → ${base}(_ON/_SELECTED/_SELECTED_ON)` + (name==='IMPLEMENT'?'':' (nome DEFAULT_* não verificado para este tipo)'));
      }
    }

    // 5) foldable: remove foldingConfigurations
    for (const fb of Array.from(root.getElementsByTagName('foldable'))){
      if (F19){
        // FS19: foldable/foldingConfigurations/foldingConfiguration/foldingParts (embrulha se vier solto)
        if (!kids(fb).some(k=>k.tagName==='foldingConfigurations') && kids(fb).some(k=>k.tagName==='foldingParts')){
          const fcs1 = doc.createElement('foldingConfigurations'), fc = doc.createElement('foldingConfiguration');
          kids(fb).filter(k=>k.tagName==='foldingParts').forEach(k=>fc.appendChild(k));
          fcs1.appendChild(fc); fb.appendChild(fcs1);
          R('ok','foldable: foldingParts embrulhado em foldingConfigurations (formato FS19)');
        }
        continue;
      }
      const fcs = kids(fb).filter(k=>k.tagName==='foldingConfigurations');
      for (const fcs1 of fcs){
        const fc = kids(fcs1).find(k=>k.tagName==='foldingConfiguration');
        if (fc) kids(fc).forEach(k=>fb.appendChild(k));
        fb.removeChild(fcs1);
        R('ok','foldable: foldingConfigurations/foldingConfiguration desembrulhado');
      }
    }

    // 5a) motor FS22 → FS19: herança entre motorConfigurations, curva de torque normRpm, consumidores air/def
    if (F19){
      const numA = (e,a,d)=>{ const v = e && parseFloat(e.getAttribute(a)); return isFinite(v) ? v : d; };
      // (i) FS22 deixa as motorConfigurations 2..N só com <motor torqueScale=".."/>; o FS19 exige motor + torque + transmission completos
      for (const mc of Array.from(root.getElementsByTagName('motorConfigurations'))){
        const cfgs = kids(mc).filter(k=>k.tagName==='motorConfiguration');
        const base = cfgs[0], bm = base && kids(base).find(k=>k.tagName==='motor');
        if (!bm || !kids(bm).some(k=>k.tagName==='torque')) continue;
        const bt = kids(base).find(k=>k.tagName==='transmission');
        cfgs.slice(1).forEach((c,i)=>{
          let m = kids(c).find(k=>k.tagName==='motor');
          if (!m){ m = doc.createElement('motor'); c.insertBefore(m, c.firstChild); }
          if (!kids(m).some(k=>k.tagName==='torque')){
            for (const a of Array.from(bm.attributes)) if (!m.hasAttribute(a.name)) m.setAttribute(a.name, a.value);
            kids(bm).filter(k=>k.tagName==='torque').forEach(t=>m.appendChild(t.cloneNode(true)));
            R('ok', `motorConfiguration ${i+2} ("${c.getAttribute('name')||''}"): motor/curva de torque herdados da configuração 1 (o FS19 não herda)`);
          }
          if (bt && !kids(c).some(k=>k.tagName==='transmission')){
            const t2 = bt.cloneNode(true); const after = m.nextSibling; c.insertBefore(t2, after);
          }
        });
      }
      // (ii) torque rpm="850" (FS22, absoluto) → normRpm (FS19 = rpm ÷ rpmMáx; pontos acima do rpmMáx são cortados e o ponto 1.0 é interpolado)
      let tn = 0;
      for (const m of Array.from(root.getElementsByTagName('motor'))){
        const ts = kids(m).filter(k=>k.tagName==='torque');
        if (!ts.length || !ts.some(t=>t.hasAttribute('rpm') && !t.hasAttribute('normRpm'))) continue;
        const maxRpm = numA(m,'maxRpm', Math.max(...ts.map(t=>numA(t,'rpm',0))));
        let pts = ts.map(t=>({n: numA(t,'rpm',0)/maxRpm, v: numA(t,'torque',0)})).sort((a,b)=>a.n-b.n);
        const out = [];
        for (let i=0;i<pts.length;i++){
          if (pts[i].n <= 1) out.push(pts[i]);
          else {
            if (out.length && out[out.length-1].n < 1){ const a = out[out.length-1], b = pts[i]; out.push({n:1, v: a.v + (b.v-a.v)*(1-a.n)/(b.n-a.n)}); }
            break;
          }
        }
        ts.forEach(t=>m.removeChild(t));
        for (const p of out){ const t = doc.createElement('torque'); t.setAttribute('normRpm', (+p.n.toFixed(4)).toString()); t.setAttribute('torque', (+p.v.toFixed(4)).toString()); m.appendChild(t); }
        tn++;
      }
      if (tn) R('ok', `motor: ${tn} curva(s) de torque convertida(s) de rpm → normRpm (formato FS19; sem isso o veículo não carrega)`);
      // (iii) consumidores que o FS19 não tem (AdBlue "def" e ar "air") e o atributo axleRatio do FS22
      for (const c of Array.from(root.getElementsByTagName('consumer'))){
        const ft = (c.getAttribute('fillType')||'').toLowerCase();
        if (ft==='def' || ft==='air'){ c.parentNode.removeChild(c); R('ok', `consumer fillType="${ft}" removido (não existe no FS19/FS20; fillUnit mantido para não mudar os índices)`); }
      }
      for (const tr of Array.from(root.getElementsByTagName('transmission'))) if (tr.hasAttribute('axleRatio')) tr.removeAttribute('axleRatio');
    }

    // 5b) transmissão: FS22 (groups/forwardGear maxSpeed) → FS19 (min/maxForward/BackwardGearRatio)
    if (F19){
      for (const tr of Array.from(root.getElementsByTagName('transmission'))){
        if (tr.hasAttribute('minForwardGearRatio')) continue;
        const allF = Array.from(tr.getElementsByTagName('forwardGear')), allB = Array.from(tr.getElementsByTagName('backwardGear'));
        if (!allF.length) continue;
        const motor = tr.parentNode && kids(tr.parentNode).find(k=>k.tagName==='motor');
        const num = (e,a)=>{ const v = e && parseFloat(e.getAttribute(a)); return isFinite(v) ? v : 0; };
        const maxRpm = num(motor,'maxRpm') || 2200;
        const vF = Math.max(num(motor,'maxForwardSpeed'), ...allF.map(e=>num(e,'maxSpeed')));
        const vB = Math.max(num(motor,'maxBackwardSpeed'), ...allB.map(e=>num(e,'maxSpeed')));
        const transmissionIndex = Array.from(root.getElementsByTagName('transmission')).indexOf(tr);
        ctx.transmissionData.push({file: fname, index: transmissionIndex, maxRpm, vF, vB});
        const rad = ctx.wheelRadius || 0.5;
        // razão = rpm do motor ÷ rpm da roda na velocidade máxima (confere com o AW700: raio 0,43, 2500 rpm, 110 km/h → 3.68; 15 km/h → 27.02)
        const ratio = v => maxRpm / ((v/3.6) / (2*Math.PI*rad) * 60);
        if (vF > 0){
          while (tr.firstChild) tr.removeChild(tr.firstChild);
          for (const a of ['autoGearChangeTime','gearChangeTime','name']) tr.removeAttribute(a);
          tr.setAttribute('minForwardGearRatio', ratio(vF).toFixed(2));
          tr.setAttribute('maxForwardGearRatio', '200');
          tr.setAttribute('minBackwardGearRatio', (vB>0 ? ratio(vB) : ratio(vF)*7.3).toFixed(2));
          tr.setAttribute('maxBackwardGearRatio', '200');
          R('ok', `transmission: marchas FS22 → razões FS19 (frente ${tr.getAttribute('minForwardGearRatio')}, ré ${tr.getAttribute('minBackwardGearRatio')}; raio ${rad} m, ${maxRpm} rpm, ${vF}/${vB} km/h)`);
        }
      }
    }

    // 6) sprayer: loadInfoIndex = unloadInfoIndex quando ausente
    for (const sp of Array.from(root.getElementsByTagName('sprayer'))){
      if (sp.hasAttribute('unloadInfoIndex') && !sp.hasAttribute('loadInfoIndex')){
        sp.setAttribute('loadInfoIndex', sp.getAttribute('unloadInfoIndex'));
        R('ok','sprayer: loadInfoIndex adicionado (igual ao unloadInfoIndex)');
      }
    }

    // 7) restaura o bloco "Non converted elements" (tireTrackAtlasIndex, ridgeMarker, testArea, brakeForce, openOnBuy…)
    for (const m of takeNonConverted(doc)){
      if (!m){ R('warn','bloco "Non converted" ilegível, ignorado'); continue; }
      mergePatch(root, m.documentElement, rep, 'vehicle');
      R('ok','elementos do bloco "Non converted" restaurados no lugar');
    }

    fixRefsXML(doc, mkFix(ctx,fname));
    return doc;
  }

  /* ---------- i3d (texto) ---------- */
  function convertI3D(text, o, ctx, rep, fname){
    let t = text, n = 0; const fixI = mkFix(ctx, fname);
    t = t.replace(/filename="([^"]+)"/g, (m,f)=>{
      if (f==='$data/fs19support/shaders/vehicleShader.xml'){ n++; return 'filename="$data/shaders/vehicleShader.xml"'; }
      if (o.fs19Struct && isData(f) && /(_vmask\.(dds|png)|\.dds)$/i.test(f)){
        const nf = f.replace(/_vmask\.(dds|png)$/i,'_specular.png').replace(/\.dds$/i,'.png');
        if (nf !== f){ n++; return `filename="${nf}"`; }
      }
      { const nf = fixI(f); if (nf !== f){ n++; return `filename="${nf}"`; } }
      return m;
    });
    rep.push(['ok', `${fname}: ${n} caminho(s) de arquivo atualizado(s) (.dds→.png / shader)`]);

    if (o.addShader){
      // vehicleShader já declarado?
      let sid = (t.match(/<File fileId="(\d+)" filename="\$data\/shaders\/vehicleShader\.xml"\/>/)||[])[1];
      const mats = [...t.matchAll(/<Material\b[^>]*>[\s\S]*?<\/Material>/g)].filter(m=>
        !/customShaderId=/.test(m[0]) && !/<Texture\b/.test(m[0]) && /<(Normalmap|Glossmap)\b/.test(m[0]));
      if (mats.length){
        if (!sid){
          const ids = [...t.matchAll(/<File fileId="(\d+)"/g)].map(m=>+m[1]);
          sid = String(Math.max(0,...ids)+1);
          t = t.replace(/<Files>/, `<Files>\n    <File fileId="${sid}" filename="$data/shaders/vehicleShader.xml"/>`);
        }
        let c = 0;
        t = t.replace(/<Material\b([^>]*)>([\s\S]*?)<\/Material>/g, (m,a,inner)=>{
          if (/customShaderId=/.test(m) || /<Texture\b/.test(m) || !/<(Normalmap|Glossmap)\b/.test(m)) return m;
          c++;
          return `<Material${a} customShaderId="${sid}">${inner.replace(/\s*$/,'')}\n      <CustomParameter name="RDT" value="1 1 0 0"/>\n      <CustomParameter name="dirtColor" value="0.2 0.14 0.08 0"/>\n    </Material>`;
        });
        rep.push(['ok', `${fname}: vehicleShader adicionado em ${c} material(is) (RDT 1 1 0 0 + dirtColor padrão; ajuste no GIANTS Editor se quiser)`]);
      }
    }
    return t;
  }

  /* ---------- .shapes (binário) ---------- */
  function checkShapes(buf, fname, rep){
    const v = new DataView(buf).getUint16(0,true);
    if (v > 5) rep.push(['warn', `${fname}: formato shapes v${v} (FS22/GIANTS Editor 9). O FS20 usa v5 — este arquivo precisa ser reexportado no GIANTS Editor 8.2.2 (o navegador não consegue converter o binário).`]);
    else rep.push(['ok', `${fname}: shapes v${v} (compatível, copiado sem alterações)`]);
    return v;
  }


  /* ---------- validação: TODOS os .shapes do ZIP convertido precisam estar em v5 e abrir sem erro ---------- */
  async function validateShapes(out, rep){
    const list = Object.keys(out.files).filter(n=>!out.files[n].dir && /\.shapes$/i.test(n));
    if (!list.length){ rep.push(['inf','Nenhum arquivo .shapes no mod']); return; }
    let ok = 0; const bad = [];
    for (const n of list){
      try{
        const u8 = new Uint8Array(await out.file(n).async('arraybuffer'));
        if (u8[0] > 5) throw new Error('ainda está na versão v'+u8[0]);
        if (u8[0] === 5){ const f = ShapesConverter.decrypt(u8); if (!f.entities.length) throw new Error('sem entidades'); }
        ok++;
      } catch(e){ bad.push(n+' ('+e.message+')'); }
    }
    rep.push([bad.length?'err':'ok', `shapes: ${ok} de ${list.length} arquivo(s) .shapes conferidos em v5/compatível no ZIP final`]);
    bad.forEach(b=>rep.push(['err',`shapes NÃO convertido: ${b} — reexporte no GIANTS Editor 8.2.2`]));
  }

  /* ---------- validação: caminhos de nó do XML existem na cena do .i3d? ---------- */
  async function validateNodes(out, rep){
    const names = Object.keys(out.files).filter(n=>!out.files[n].dir);
    for (const n of names){
      if (!/\.xml$/i.test(n)) continue;
      let xdoc; try { xdoc = parseXML(await out.file(n).async('string')); } catch(e){ continue; }
      if (xdoc.documentElement.tagName !== 'vehicle') continue;
      const fnEl = xdoc.getElementsByTagName('filename')[0]; if (!fnEl) continue;
      const i3dName = norm(fnEl.textContent.trim()); const i3dFile = out.file(i3dName);
      if (!i3dFile){ rep.push(['err', `${n}: o .i3d "${i3dName}" não está no ZIP`]); continue; }
      let idoc; try { idoc = new DOMParser().parseFromString(stripBOM(await i3dFile.async('string')), 'application/xml'); } catch(e){ continue; }
      const scene = idoc.getElementsByTagName('Scene')[0]; if (!scene) continue;
      const bad = []; let total = 0;
      const resolve = path => {
        const m = path.match(/^(\d+)>([\d|]+)$/); if (!m) return true;
        let node = kids(scene)[+m[1]]; if (!node) return false;
        for (const i of m[2].split('|')){ node = node && kids(node)[+i]; if (!node) return false; }
        return true;
      };
      const refs = [];
      (function walk(e){
        for (const a of Array.from(e.attributes)) if (/^\d+>[\d|]+$/.test(a.value)) refs.push({tag:e.tagName, attr:a.name, v:a.value});
        kids(e).forEach(walk);
      })(xdoc.documentElement);
      total = refs.length;
      let badRefs = refs.filter(r=>!resolve(r.v));
      // IMPORTANTE: referências de nós pertencem ao mod original.
      // O conversor apenas valida e informa referências inexistentes; nunca reescreve node="0>...".
      for (const r of badRefs) bad.push(`<${r.tag} ${r.attr}="${r.v}">`);
      if (!bad.length) rep.push(['ok', `${n}: ${total} referências de nó conferem com o ${i3dName}`]);
      else {
        rep.push(['warn', `${n}: ${bad.length} de ${total} referências de nó NÃO existem na cena de ${i3dName} — o jogo normalmente não consegue carregar o veículo assim (a loja/lista do mod pode nem abrir). Ex.: ${bad.slice(0,4).join(', ')}`]);
        rep.push(['warn', `  Causa comum: o .i3d de origem não tem os nós (marcadores, áreas, pistões…) que o XML espera, ou a ordem dos filhos mudou. Confira se o mod original funciona no FS22; senão, abra o .i3d no GIANTS Editor e recrie/reordene esses nós.`]);
      }
    }
  }

  /* ---------- validação: arquivos citados nos XML/i3d que não existem no ZIP ---------- */
  async function validateFiles(out, rep){
    const all = new Set(Object.keys(out.files).filter(n=>!out.files[n].dir).map(low));
    const EXT = /\.(png|dds|jpg|tga|ogg|wav|i3d|xml|lua|shapes)$/i;
    const join = (d,v)=>{ const st=[]; for (const q of (d?d.split('/'):[]).concat(low(v).split('/'))){ if (q==='..') st.pop(); else if (q!=='.' && q!=='') st.push(q); } return st.join('/'); };
    let total = 0, gameDataTotal = 0;
    for (const n of Object.keys(out.files)){
      if (out.files[n].dir || !/\.(xml|i3d)$/i.test(n)) continue;
      const txt = stripBOM(await out.file(n).async('string')); const refs = new Set();
      if (/\.i3d$/i.test(n)) for (const m of txt.matchAll(/filename="([^"]+)"/g)) refs.add(m[1]);
      else { try { (function walk(e){ for (const a of Array.from(e.attributes)) refs.add(a.value); const t=e.childNodes.length===1&&e.firstChild.nodeType===3?e.textContent.trim():''; if(t) refs.add(t); kids(e).forEach(walk); })(parseXML(txt).documentElement); } catch(e){ continue; } }
      const dir = low(n).includes('/') ? low(n).replace(/\/[^\/]*$/,'') : '';
      const gameData = [...refs].filter(v=>/^\$data[s]?\//i.test(v) && EXT.test(v) && !/\/wheels?\//i.test(v));
      if (gameData.length) {
        gameDataTotal += gameData.length;
        const uniqueData = [...new Set(gameData)];
        rep.push(['warn', `${n}: ${uniqueData.length} referência(s) externas de conteúdo-base ($data) identificadas. Elas não estão no ZIP e precisam existir no FS19; sem um manifesto oficial dos arquivos do jogo, a verificação automática não consegue confirmar cada caminho. Ex.: ${uniqueData.slice(0,3).join(', ')}`]);
      }
      const miss = [...refs].filter(v=>!v.startsWith('$') && !/^[a-z]+:\/\//i.test(v) && EXT.test(v) && !all.has(join(dir,v)) && !all.has(join('',v)));
      if (miss.length){ total += miss.length; rep.push(['warn', `${n}: ${miss.length} arquivo(s) citado(s) que NÃO existem no ZIP (o modelo pode ficar "carregando" para sempre na loja). Ex.: ${miss.slice(0,3).join(', ')}`]); }
    }
    if (!total && !gameDataTotal) rep.push(['ok', 'Todos os arquivos citados nos XML/i3d existem no ZIP']);
  }

  /* Referências $data/shared/wheels/tires/... só existem no FS22 (no FS19 a pasta é shared/wheels/<marca>/<modelo>).
     Não dá para trocar às cegas, então avisa exatamente quais arquivos e caminhos ficaram sem equivalente. */
  async function warnFs22OnlyData(out, rep){
    const hits = new Map();
    for (const n of Object.keys(out.files)){
      if (out.files[n].dir || !/\.(xml|i3d)$/i.test(n)) continue;
      const t = await out.file(n).async('string');
      for (const m of t.matchAll(/\$data\/[^"'<> \t\r\n]*wheels?\/[^"'<> \t\r\n]+/gi)){
        if (!hits.has(m[0])) hits.set(m[0], new Set());
        hits.get(m[0]).add(n);
      }
    }
    if (!hits.size) return;
    const xmls = [...hits.keys()].filter(k => /\.xml$/i.test(k));
    const ex = [...hits.entries()].slice(0, 5).map(([k, v]) => k + ' (em ' + [...v].slice(0, 2).join(', ') + ')').join('; ');
    rep.push(['warn', hits.size + ' referência(s) de roda encontrada(s) em $data no mod'
      + (xmls.length ? ' — ' + xmls.length + ' são XMLs de roda' : '') + '. Verifique a referência antes de continuar ou substitua a roda. Ex.: ' + ex]);
  }

  /* ---------- pipeline principal ---------- */
  async function convert(file, opts, onProgress){
    const o = Object.assign({descVersion:44, halveTextures:true, addShader:false, convertShapes:true, keepDDS:false, fs19Struct:true}, opts||{});
    const rep = [['inf', 'Perfil de destino FS19 ativo: modDesc descVersion=44; estruturas de rodas e SHAPES serão validadas no ZIP final.']], inZip = (file && file.files && typeof file.file === 'function') ? file : await JSZip.loadAsync(file), out = new JSZip();
    const names = Object.keys(inZip.files).filter(n=>!inZip.files[n].dir);

    // pasta raiz única dentro do zip? (ex.: "MeuMod/modDesc.xml")
    let prefix = '';
    const md = names.find(n=>/(^|\/)modDesc\.xml$/i.test(n));
    if (!md) throw new Error('modDesc.xml não encontrado no ZIP');
    prefix = md.slice(0, md.length - 'modDesc.xml'.length);
    const rel = n => n.slice(prefix.length);
    const files = names.filter(n=>n.startsWith(prefix));
    const have = new Set(files.map(n=>low(rel(n))));

    // 1) quais DDS serão convertidos
    const conv = new Set(); const ctx = {conv, have, wheelRadius:0, transmissionData:[]};
    // maior raio de roda do mod (usado para converter a transmissão FS22 → FS19)
    for (const n of files){
      if (!/\.xml$/i.test(n)) continue;
      const tx = decodeText(await inZip.files[n].async('uint8array'));
      for (const m of tx.matchAll(/<(?:physics|wheel)\\b[^>]*\\bradius\\s*=\\s*(['\"])([\\d.]+)\\1/gi)) { const v=Number(m[2]); if(v>0) ctx.wheelRadius=Math.max(ctx.wheelRadius,v); }
    }
    if (o.fs19Struct) rep.push(['inf', `modo estrutura FS19 ativo | raio de roda detectado: ${ctx.wheelRadius || 'nenhum'}`]);
    if (!ctx.wheelRadius) rep.push(['warn', 'Raio das rodas não identificado; a transmissão usará 0,5 m e isso pode alterar as marchas.']);
    if (!o.keepDDS) for (const n of files){ const r = rel(n); if (/\.dds$/i.test(r)) conv.add(low(r)); }   // inclui DDS que já têm PNG ao lado: as referências também passam a apontar para .png
    rep.push(['inf', o.keepDDS ? `${files.length} arquivos | texturas DDS mantidas como estão (destino FS19)` : `${files.length} arquivos | ${conv.size} textura(s) DDS a converter para PNG`]);

    let done = 0; const total = files.length;
    const tick = ()=>onProgress && onProgress(++done/total);
    const storeRoots = [];
    const xmlQueue = [];

    for (const n of files){
      const r = rel(n), lr = low(r);
      const buf = await inZip.files[n].async('arraybuffer');

      if (/\.dds$/i.test(r) && o.keepDDS){ out.file(r, buf); }
      else if (/\.dds$/i.test(r)){
        if (have.has(low(r.replace(/\.dds$/i,'.png')))){
          rep.push(['inf', `textura: ${r} ignorada (já existe PNG equivalente, referências apontam para ele)`]);
        } else if (conv.has(lr)){
          try{
            let img = decodeDDS(buf); const w0=img.W,h0=img.H;
            if (o.halveTextures && img.W>=8 && img.H>=8) img = halve(img);
            out.file(r.replace(/\.dds$/i,'.png'), await encodePNG(img));
            rep.push(['ok', `textura: ${r} (${w0}×${h0}) → .png (${img.W}×${img.H})`]);
          } catch(e){
            out.file(r, buf); conv.delete(lr);
            rep.push(['warn', `textura: ${r} não convertida para PNG (${e.message}) — mantida como .dds (o jogo lê DDS normalmente)`]);
          }
        } else rep.push(['inf', `textura: ${r} ignorada (já existe PNG equivalente)`]);
      }
      else if (/\.xml$/i.test(r)) xmlQueue.push({n,r,buf});
      else if (/\.i3d$/i.test(r)) xmlQueue.push({n,r,buf,i3d:true});
      else if (/\.shapes$/i.test(r)){
        {   // sempre converte todo .shapes, em qualquer subpasta
          try{
            const res = ShapesConverter.convert(new Uint8Array(buf));
            res.rep.forEach(([l,m])=>rep.push([l,`${r}: ${m}`]));
            out.file(r, res.data);
          } catch(e){ rep.push(['err',`${r}: ${e.message} — copiado sem alterações`]); out.file(r, buf); }
        }
      }
      else out.file(r, buf);
      tick();
    }

    // 2) XML / i3d depois que a lista de texturas convertidas está pronta
    const modDescItem = xmlQueue.find(x=>/^modDesc\.xml$/i.test(x.r));
    let mdRes = null;
    if (modDescItem){
      mdRes = convertModDesc(decodeText(modDescItem.buf), o, ctx, rep, storeRoots);
    }
    for (const x of xmlQueue){
      if (x === modDescItem) continue;
      const txt = decodeText(x.buf);
      if (x.i3d){ out.file(x.r, convertI3D(stripBOM(txt), o, ctx, rep, x.r)); continue; }
      let doc = null;
      try { doc = convertVehicle(txt, o, ctx, rep, x.r); }
      catch(e){ rep.push(['err', `${x.r}: ${e.message} — copiado sem alterações`]); out.file(x.r, x.buf); continue; }
      if (doc) out.file(x.r, serialize(doc, {keepXsi:o.fs19Struct}));
      else {                                    // xml que não é veículo (ex.: vehicleShaderDirt.xml)
        try { const d = parseXML(txt); fixRefsXML(d, mkFix(ctx, x.r)); out.file(x.r, /\.dds/i.test(txt) ? serialize(d, {keepXsi:o.fs19Struct}) : stripBOM(txt)); }
        catch(e){ out.file(x.r, x.buf); }
        rep.push(['inf', `${x.r}: não é veículo, mantido`]);
      }
    }

    // 3) modDesc: rootNode nos storeItems que apontam para <vehicle>
    if (mdRes){
      for (const si of Array.from(mdRes.root.getElementsByTagName('storeItem'))){
        const f = si.getAttribute('xmlFilename');
        const item = xmlQueue.find(x=>low(x.r)===low(f||''));
        if (item && /<vehicle[\s>]/.test(decodeText(item.buf)) && !si.hasAttribute('rootNode')){
          si.setAttribute('rootNode','vehicle'); rep.push(['ok',`modDesc: storeItem ${f} → rootNode="vehicle"`]);
        }
      }
      out.file('modDesc.xml', serialize(mdRes.doc, {keepCDATA:o.fs19Struct}));
    }

    await validateShapes(out, rep);
    await validateNodes(out, rep);
    await validateFiles(out, rep);
    await warnFs22OnlyData(out, rep);

    // 4) avisos de recursos que o FS20 não possui
    for (const x of xmlQueue){
      const t = decodeText(x.buf);
      if (/<productions?\b|<placeable\b|<husbandry\b|<animal/i.test(t))
        rep.push(['warn', `${x.r}: contém elementos exclusivos do FS22 (produções/placeables/animais) — não são convertidos`]);
    }
    return {zip: out, report: rep, transmissionData: ctx.transmissionData};
  }

  return {convert, decodeDDS, encodePNG};
})();

/* ===== js/converters/placeableConverter.js ===== */
/* ======================================================================
   PlaceableConverter — conversão EXPERIMENTAL de placeables FS22 → FS20/FS19.
   Roda DEPOIS do conversor principal, sobre o ZIP já convertido (texturas
   .png, i3d, referências e modDesc já tratados por FS22toFS20).

   Só converte placeables SIMPLES: type "simplePlaceable" ou "decoObject", ou
   um tipo do próprio modDesc que herde deles sem <specialization> própria.
   Produções, animais, estações de compra/venda e tipos com script próprio não
   têm conversão mecânica possível: ficam como estão e o aviso do conversor
   principal continua valendo.

   Regras aplicadas (formato FS22 → formato FS19/FS20):
     • <base><filename>X</filename>…</base>  →  <filename>X</filename> na raiz
       (demais filhos de <base>, como canBeRenamed, não existem no FS19: removidos)
     • <storeData><brush>…</brush>           →  removido (editor de construção do FS22)
     • <placement><sounds>…                  →  removido
     • <ai>, <indoorAreas>, <infoTrigger>    →  removidos (só existem no FS22)
     • type decoObject / tipo próprio simples →  simplePlaceable
   Limite: estas regras vêm da documentação/estrutura conhecida do FS22 e do
   formato FS19; NÃO foram validadas dentro do jogo. O relatório avisa isso.
   ====================================================================== */
const PlaceableConverter = (() => {
  const SIMPLE_BASE = ['simplePlaceable', 'decoObject'];
  const KEEP_TOP = ['storeData', 'filename', 'placement', 'clearAreas', 'testAreas', 'leveling', 'i3dMappings', 'hotspots', 'tipOcclusionUpdateAreas'];
  const REMOVE_TOP = ['base', 'ai', 'indoorAreas', 'infoTrigger'];
  const XMLH = '<?xml version="1.0" encoding="utf-8" standalone="no" ?>\n';

  const kids = el => Array.from(el.childNodes).filter(n => n.nodeType === 1);
  const child = (el, tag) => kids(el).find(k => k.tagName === tag) || null;

  /* tipos definidos no modDesc: {nome: {parent, specializations}} */
  function readTypes(modDescText){
    const types = {};
    try {
      const doc = new DOMParser().parseFromString(String(modDescText).replace(/^\uFEFF/, ''), 'application/xml');
      for (const t of Array.from(doc.getElementsByTagName('type'))){
        if (!t.parentNode || t.parentNode.tagName !== 'placeableTypes') continue;
        types[t.getAttribute('name')] = {parent: t.getAttribute('parent') || '',
                                         specializations: Array.from(t.childNodes).filter(n => n.nodeType === 1 && n.tagName === 'specialization').length};
      }
    } catch (e) { /* modDesc ilegível: sem tipos próprios */ }
    return types;
  }

  /* {simple, reason}: o tipo pode ser tratado como simplePlaceable? */
  function typeInfo(type, types, depth){
    types = types || {}; depth = depth || 0;
    if (!type) return {simple: false, reason: 'placeable sem atributo type'};
    if (SIMPLE_BASE.includes(type)) return {simple: true, reason: ''};
    const t = types[type];
    if (!t) return {simple: false, reason: 'tipo "' + type + '" não é um placeable simples (produção, animais, estação etc. não têm conversão automática)'};
    if (t.specializations) return {simple: false, reason: 'tipo "' + type + '" usa especializações próprias (scripts do mod)'};
    if (depth > 8) return {simple: false, reason: 'herança de tipos muito profunda'};
    return typeInfo(t.parent, types, depth + 1);
  }

  /* converte o texto de um XML <placeable>. Devolve {ok, text, notes[], warns[], reason} */
  function convertText(text, types){
    let doc;
    try {
      doc = new DOMParser().parseFromString(String(text).replace(/^\uFEFF/, '').replace(/^\s+/, ''), 'application/xml');
      if (doc.getElementsByTagName('parsererror')[0]) throw new Error('XML inválido');
    } catch (e) { return {ok: false, reason: e.message, notes: [], warns: []}; }
    const root = doc.documentElement;
    if (root.tagName !== 'placeable') return {ok: false, reason: 'não é <placeable>', notes: [], warns: []};
    const info = typeInfo(root.getAttribute('type'), types);
    if (!info.simple) return {ok: false, reason: info.reason, notes: [], warns: []};

    const notes = [], warns = [];
    const ws = s => doc.createTextNode(s);
    const rm = el => {                                              // remove o elemento e a quebra de linha que o precedia
      const prev = el.previousSibling;
      if (prev && prev.nodeType === 3 && !prev.nodeValue.trim()) prev.parentNode.removeChild(prev);
      el.parentNode.removeChild(el);
    };

    // 1) type
    const type = root.getAttribute('type');
    if (type !== 'simplePlaceable'){ root.setAttribute('type', 'simplePlaceable'); notes.push('type "' + type + '" → simplePlaceable'); }

    // 2) <base><filename> → <filename> na raiz
    const base = child(root, 'base');
    if (base){
      const fn = child(base, 'filename');
      if (fn && !child(root, 'filename')){
        const nf = doc.createElement('filename'); nf.textContent = fn.textContent.trim();
        const sd = child(root, 'storeData');
        const ref = sd ? sd.nextSibling : root.firstChild;
        root.insertBefore(nf, ref); root.insertBefore(ws('\n    '), nf);
        notes.push('<base><filename> → <filename>');
      } else if (!fn) warns.push('<base> sem <filename>: o placeable não terá modelo 3D');
      const extra = kids(base).filter(k => k.tagName !== 'filename').map(k => k.tagName);
      if (extra.length) notes.push('<base> removido (' + extra.join(', ') + ' não existem no FS19)');
    } else if (!child(root, 'filename')) warns.push('placeable sem <base><filename> nem <filename>: sem modelo 3D');

    // 3) <storeData><brush>
    const sd = child(root, 'storeData');
    if (sd){
      const brush = child(sd, 'brush');
      if (brush){ rm(brush); notes.push('<brush> removido'); }
      const cat = child(sd, 'category');
      if (cat) warns.push('categoria da loja "' + cat.textContent.trim() + '" é do FS22; confira se existe no FS20/FS19 (senão o item não aparece na loja)');
    }

    // 4) <placement><sounds>
    const pl = child(root, 'placement');
    if (pl){ const so = child(pl, 'sounds'); if (so){ rm(so); notes.push('<placement><sounds> removido'); } }

    // 5) elementos que só existem no FS22
    for (const tag of REMOVE_TOP){
      for (const el of kids(root).filter(k => k.tagName === tag)){
        if (tag === 'base') continue;                               // já tratado
        rm(el); notes.push('<' + tag + '> removido');
      }
    }
    if (base) rm(base);

    // 6) o que sobrou e não é conhecido
    const unknown = kids(root).map(k => k.tagName).filter(t => !KEEP_TOP.includes(t));
    if (unknown.length) warns.push('elementos mantidos sem equivalente verificado no FS19: ' + [...new Set(unknown)].join(', '));
    if (child(root, 'leveling') || child(root, 'clearAreas')) warns.push('<leveling>/<clearAreas> mantidos no formato do FS22; confira o nivelamento no jogo');

    const out = new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '').replace(/\n[ \t]*\n+/g, '\n');
    return {ok: true, text: XMLH + out + '\n', notes, warns, reason: ''};
  }

  /* pós-processa o resultado de FS22toFS20.convert: {zip, report} (altera os dois) */
  async function apply(result){
    const out = result.zip, rep = result.report;
    const md = out.file('modDesc.xml');
    const types = md ? readTypes(await md.async('string')) : {};
    const names = Object.keys(out.files).filter(n => !out.files[n].dir && /\.xml$/i.test(n) && !/^modDesc\.xml$/i.test(n));
    let converted = 0;
    for (const n of names){
      const text = await out.file(n).async('string');
      if (!/<placeable[\s>]/.test(text)) continue;
      const r = convertText(text, types);
      if (!r.ok) continue;                                          // não suportado: o aviso do conversor principal já cobre
      out.file(n, r.text); converted++;
      // troca as linhas do conversor principal sobre este arquivo ("não é veículo", "não são convertidos")
      for (let i = rep.length - 1; i >= 0; i--)
        if (rep[i][1].startsWith(n + ': não é veículo') || rep[i][1].startsWith(n + ': contém elementos exclusivos')) rep.splice(i, 1);
      rep.push(['ok', n + ': placeable convertido' + (r.notes.length ? ' — ' + r.notes.join('; ') : '')]);
      for (const w of r.warns) rep.push(['warn', n + ': ' + w]);
    }
    if (converted) rep.push(['warn', 'Conversão de placeables é EXPERIMENTAL (' + converted + ' arquivo(s)): segue as regras do formato FS22→FS19 conhecidas, mas não foi validada dentro do jogo. Teste e confira o log do jogo.']);
    return converted;
  }

  return {convertText, apply, typeInfo, readTypes, SIMPLE_BASE};
})();

/* ===== js/analysis/zipAnalyzer.js ===== */
/* ======================================================================
   ZipAnalyzer — abre o ZIP do mod e monta o INVENTÁRIO.
   Não modifica nada: só lê. O objeto de inventário é dado puro (JSON) e
   NÃO guarda referência ao JSZip: o ZIP é devolvido à parte por open()
   e quem o recebeu decide quando soltá-lo.
   ====================================================================== */
const ZipAnalyzer = (() => {
  const LIMITS = {maxEntries: 200000, maxPathLength: 240};
  const tick = () => new Promise(r => setTimeout(r, 0));

  /* Aceita File/Blob/ArrayBuffer/Uint8Array ou uma instância de JSZip já carregada
     (usado para verificar o ZIP convertido sem gerar o arquivo de novo). */
  async function open(input){
    if (typeof JSZip === 'undefined') throw new Error('JSZip não carregou (sem internet?)');
    let zip;
    if (input instanceof JSZip) zip = input;
    else zip = await JSZip.loadAsync(input);
    const n = Object.keys(zip.files).length;
    if (n > LIMITS.maxEntries) throw new Error('ZIP com entradas demais (' + n + '); limite de segurança: ' + LIMITS.maxEntries);
    return zip;
  }

  /* tamanho descompactado SEM extrair, quando o JSZip sabe; senão extrai e mede */
  async function sizeOf(entry){
    const d = entry._data;
    if (d && typeof d.uncompressedSize === 'number') return d.uncompressedSize;
    if (d instanceof ArrayBuffer || ArrayBuffer.isView(d)) return d.byteLength;
    return (await entry.async('uint8array')).length;
  }
  const crcOf = entry => (entry._data && typeof entry._data.crc32 === 'number') ? entry._data.crc32 : null;

  async function readBytes(zip, path){
    const f = zip.file(path);
    if (!f) throw new Error('arquivo não está no ZIP: ' + path);
    return f.async('uint8array');
  }

  /* ---------- SHA-256 (WebCrypto quando existe; senão implementação própria) ---------- */
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function sha256js(u8){
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const W = new Uint32Array(64), len = u8.length;
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    function block(dv, off){
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++){
        const s0 = rotr(W[i-15], 7) ^ rotr(W[i-15], 18) ^ (W[i-15] >>> 3);
        const s1 = rotr(W[i-2], 17) ^ rotr(W[i-2], 19) ^ (W[i-2] >>> 10);
        W[i] = (W[i-16] + s0 + W[i-7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++){
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    const full = len - (len % 64);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    for (let o = 0; o < full; o += 64) block(dv, o);
    const tailLen = len - full, padLen = tailLen < 56 ? 64 : 128;
    const tail = new Uint8Array(padLen); tail.set(u8.subarray(full)); tail[tailLen] = 0x80;
    const tdv = new DataView(tail.buffer);
    tdv.setUint32(padLen - 8, Math.floor(len / 0x20000000), false); tdv.setUint32(padLen - 4, (len << 3) >>> 0, false);
    for (let o = 0; o < padLen; o += 64) block(tdv, o);
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }
  async function sha256(u8){
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest){
        const h = new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
        return Array.from(h, b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* cai para a versão em JS */ }
    return sha256js(u8);
  }

  /* ---------- inventário ---------- */
  async function inventory(zip, opts){
    opts = opts || {};
    const progress = opts.onProgress || (() => {});
    const names = Object.keys(zip.files).filter(n => !zip.files[n].dir);

    // mesma regra do conversor: primeiro modDesc.xml encontrado (na ordem do ZIP) define a raiz do mod
    const modDescCandidates = names.filter(n => /(^|\/)modDesc\.xml$/i.test(n));
    const modDescPath = modDescCandidates[0] || null;
    const rootPrefix = modDescPath ? modDescPath.slice(0, modDescPath.length - 'modDesc.xml'.length) : '';

    const files = [], crcs = new Map(), folders = new Set();
    for (const n of Object.keys(zip.files)){            // pastas explícitas
      if (zip.files[n].dir) folders.add(n.replace(/\/+$/, ''));
    }
    let i = 0;
    for (const n of names){
      const entry = zip.files[n];
      const size = await sizeOf(entry);
      const inRoot = n.startsWith(rootPrefix);
      const ext = PathUtils.extname(n);
      files.push({path: n, rel: inRoot ? n.slice(rootPrefix.length) : null, size, ext, type: PathUtils.typeOf(n), inRoot});
      const c = crcOf(entry); if (c !== null) crcs.set(n, c);
      const parts = n.split('/'); parts.pop();
      for (let k = 1; k <= parts.length; k++) folders.add(parts.slice(0, k).join('/'));
      if (++i % 400 === 0){ progress(i / names.length * 0.5, 'Inventário'); await tick(); }
    }
    folders.delete('');

    const byType = {};
    let totalSize = 0;
    for (const f of files){
      totalSize += f.size;
      const t = byType[f.type] || (byType[f.type] = {count: 0, size: 0});
      t.count++; t.size += f.size;
    }

    /* duplicados por caminho (só diferem em maiúsculas/minúsculas ou "\" × "/") */
    const byPath = new Map();
    for (const f of files){
      const k = PathUtils.lower(f.path);
      (byPath.get(k) || byPath.set(k, []).get(k)).push(f.path);
    }
    const dupPaths = [...byPath].filter(([, v]) => v.length > 1).map(([key, paths]) => ({key, paths}));

    /* duplicados por conteúdo: agrupa por tamanho (+ CRC quando conhecido) e confirma com SHA-256 */
    const cand = new Map();
    for (const f of files){
      if (!f.inRoot || f.size === 0 || PathUtils.isJunk(f.path)) continue;
      const k = f.size + '|' + (crcs.has(f.path) ? crcs.get(f.path) : '');
      (cand.get(k) || cand.set(k, []).get(k)).push(f);
    }
    const dupContent = [];
    let g = 0; const groups = [...cand.values()].filter(v => v.length > 1);
    for (const grp of groups){
      const byHash = new Map();
      for (const f of grp){
        const h = await sha256(await readBytes(zip, f.path));
        (byHash.get(h) || byHash.set(h, []).get(h)).push(f.path);
      }
      for (const [hash, paths] of byHash)
        if (paths.length > 1) dupContent.push({hash, size: grp[0].size, paths, wasted: grp[0].size * (paths.length - 1)});
      progress(0.5 + (++g / groups.length) * 0.5, 'Duplicados');
      await tick();
    }
    dupContent.sort((a, b) => b.paths.length - a.paths.length || b.size - a.size || a.paths[0].localeCompare(b.paths[0]));

    /* caminhos suspeitos */
    const suspicious = [];
    for (const f of files){
      const p = f.path, add = (code, message) => suspicious.push({path: p, code, message});
      if (f.type === 'executable') add('executable', 'arquivo executável/script dentro do mod (mods do jogo não precisam disso)');
      if (PathUtils.isJunk(p)) add('junk', 'lixo de sistema (macOS/Windows) — pode ser removido');
      if (p.split('/').includes('..') || /^\//.test(p) || /^[A-Za-z]:/.test(p)) add('traversal', 'caminho absoluto ou com ".." (escapa da pasta do mod)');
      if (p.includes('\\')) add('backslash', 'nome com "\\" (ZIP criado de forma não padrão; pode não extrair certo)');
      if (f.type === 'archive') add('archive', 'arquivo compactado dentro do ZIP (o jogo não lê ZIP aninhado)');
      if (p.length > LIMITS.maxPathLength) add('longPath', 'caminho muito longo (' + p.length + ' caracteres)');
    }

    return {
      modDescPath, rootPrefix, hasModDesc: !!modDescPath,
      modDescCandidates,
      files, folders: [...folders].sort(),
      totals: {fileCount: files.length, totalSize, folderCount: folders.size, byType,
               inRootCount: files.filter(f => f.inRoot).length, outsideRootCount: files.filter(f => !f.inRoot).length},
      duplicates: {paths: dupPaths, content: dupContent},
      suspicious
    };
  }

  return {open, inventory, readBytes, sha256, sha256js, LIMITS};
})();

/* ===== js/analysis/binaryInspector.js ===== */
/* ======================================================================
   BinaryInspector — "análise profunda": lê só o CABEÇALHO dos binários
   (DDS e .shapes) para dizer formato, tamanho e se o conversor consegue
   tratá-los. A lista de formatos decodificáveis espelha FS22toFS20.decodeDDS:
   BC1/BC2/BC3/BC7 e DDS sem compressão. BC4/BC5/BC6H ficam como estão.
   ====================================================================== */
const BinaryInspector = (() => {
  const tick = () => new Promise(r => setTimeout(r, 0));

  /* lê só os primeiros n bytes de uma entrada do ZIP, sem descompactar o resto quando possível */
  function readHead(entry, n){
    if (typeof entry.internalStream !== 'function')
      return entry.async('uint8array').then(u => u.subarray(0, n));
    return new Promise((resolve, reject) => {
      const parts = []; let got = 0, done = false;
      const finish = () => {
        if (done) return; done = true;
        const out = new Uint8Array(Math.min(got, n)); let o = 0;
        for (const p of parts){
          const take = Math.min(p.length, out.length - o);
          out.set(p.subarray(0, take), o); o += take; if (o >= out.length) break;
        }
        resolve(out);
      };
      const s = entry.internalStream('uint8array');
      s.on('data', d => { if (done) return; parts.push(d); got += d.length; if (got >= n){ s.pause(); finish(); } })
       .on('error', e => { if (!done){ done = true; reject(e); } })
       .on('end', finish);
      s.resume();
    });
  }

  /* ---------- DDS ---------- */
  const DXGI_FAMILY = {70:'BC1',71:'BC1',72:'BC1',73:'BC2',74:'BC2',75:'BC2',76:'BC3',77:'BC3',78:'BC3',
                       79:'BC4',80:'BC4',81:'BC4',82:'BC5',83:'BC5',84:'BC5',94:'BC6H',95:'BC6H',96:'BC6H',
                       97:'BC7',98:'BC7',99:'BC7'};
  const DXGI_DECODABLE = new Set([71, 72, 74, 75, 77, 78, 98, 99]);       // os mesmos que decodeDDS aceita
  const BLOCK_BYTES = {BC1: 8, BC4: 8, BC2: 16, BC3: 16, BC5: 16, BC6H: 16, BC7: 16};
  const isPow2 = n => n > 0 && (n & (n - 1)) === 0;

  function inspectDDS(u8, path, realSize){
    const out = {path, size: realSize != null ? realSize : u8.length, width: 0, height: 0, mipmaps: 1,
                 format: 'desconhecido', decodable: false, valid: false, truncated: false, npot: false, reason: ''};
    if (u8.length < 128){ out.reason = 'cabeçalho DDS truncado'; return out; }
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) !== 0x20534444){ out.reason = 'não é um arquivo DDS (assinatura inválida)'; return out; }
    const H = dv.getUint32(12, true), W = dv.getUint32(16, true);
    out.height = H; out.width = W; out.mipmaps = Math.max(1, dv.getUint32(28, true));
    out.npot = !(isPow2(W) && isPow2(H));
    const pf = dv.getUint32(80, true), cc = dv.getUint32(84, true);
    const fcc = String.fromCharCode(cc & 255, (cc >> 8) & 255, (cc >> 16) & 255, (cc >> 24) & 255);
    let off = 128, bpp = 0;
    if (pf & 4){
      if (fcc === 'DXT1') { out.format = 'BC1'; out.decodable = true; }
      else if (fcc === 'DXT3') { out.format = 'BC2'; out.decodable = true; }
      else if (fcc === 'DXT5') { out.format = 'BC3'; out.decodable = true; }
      else if (fcc === 'DXT2' || fcc === 'DXT4') { out.format = fcc; out.reason = 'alfa pré-multiplicado (' + fcc + ') não é decodificado'; }
      else if (fcc === 'ATI1' || fcc === 'BC4U') { out.format = 'BC4'; }
      else if (fcc === 'ATI2' || fcc === 'BC5U') { out.format = 'BC5'; }
      else if (fcc === 'DX10'){
        if (u8.length < 148){ out.reason = 'cabeçalho DX10 truncado'; return out; }
        const dxgi = dv.getUint32(128, true); off = 148; out.dxgi = dxgi;
        out.format = DXGI_FAMILY[dxgi] || 'DXGI ' + dxgi;
        out.decodable = DXGI_DECODABLE.has(dxgi);
        if (!DXGI_FAMILY[dxgi]) out.reason = 'formato DXGI ' + dxgi + ' desconhecido';
      } else out.reason = 'FourCC "' + fcc + '" desconhecido';
      if (!out.decodable && !out.reason) out.reason = 'formato ' + out.format + ' não decodifica no navegador (o .dds é mantido como está)';
    } else if (pf & 0x40){
      bpp = dv.getUint32(88, true) / 8; out.format = 'RGBA';
      out.decodable = bpp >= 1 && bpp <= 4 && Number.isInteger(bpp);
      if (!out.decodable) out.reason = 'DDS sem compressão com ' + (bpp * 8) + ' bits por pixel não é suportado';
    } else out.reason = 'formato DDS desconhecido (flags de pixel 0x' + pf.toString(16) + ')';

    // o arquivo tem pelo menos o nível base?
    let need = 0;
    if (BLOCK_BYTES[out.format]) need = off + Math.ceil(W / 4) * Math.ceil(H / 4) * BLOCK_BYTES[out.format];
    else if (out.format === 'RGBA' && bpp) need = off + W * H * bpp;
    if (need && out.size < need){ out.truncated = true; out.decodable = false; out.reason = 'arquivo DDS truncado (' + out.size + ' de ' + need + ' bytes)'; }
    out.valid = true;
    return out;
  }

  /* ---------- .shapes ---------- */
  function inspectShapes(u8, path, realSize){
    const out = {path, size: realSize != null ? realSize : u8.length, version: null, seed: null, supported: false, needsConversion: false, reason: ''};
    if (u8.length < 4){ out.reason = 'arquivo .shapes truncado'; return out; }
    out.version = u8[0]; out.seed = u8[2];
    out.supported = out.version >= 4 && out.version <= 7;
    out.needsConversion = out.version > 5 && out.supported;
    if (!out.supported) out.reason = 'versão ' + out.version + ' não reconhecida (suportadas: 4 a 7)';
    return out;
  }

  /* ---------- varre o inventário ---------- */
  async function inspect(zip, inventory, opts){
    opts = opts || {};
    const progress = opts.onProgress || (() => {});
    const dds = [], shapes = [], errors = [], formats = {};
    const targets = inventory.files.filter(f => f.inRoot && (f.ext === 'dds' || f.ext === 'shapes'));
    let i = 0;
    for (const f of targets){
      try {
        const entry = zip.file(f.path);
        const head = await readHead(entry, f.ext === 'dds' ? 148 : 8);
        if (f.ext === 'dds'){
          const r = inspectDDS(head, f.rel, f.size); dds.push(r);
          const k = r.valid ? r.format : 'inválido'; formats[k] = (formats[k] || 0) + 1;
        } else shapes.push(inspectShapes(head, f.rel, f.size));
      } catch (e) { errors.push({path: f.rel, message: e.message}); }
      if (++i % 50 === 0){ progress(i / targets.length, 'Binários'); await tick(); }
    }
    return {
      dds, shapes, formats, errors,
      summary: {
        ddsCount: dds.length,
        ddsNotDecodable: dds.filter(d => !d.decodable).length,
        ddsNpot: dds.filter(d => d.npot).length,
        shapesCount: shapes.length,
        shapesNeedConversion: shapes.filter(s => s.needsConversion).length
      }
    };
  }

  return {inspect, inspectDDS, inspectShapes, readHead};
})();

/* ===== js/analysis/xmlAnalyzer.js ===== */
/* ======================================================================
   XmlAnalyzer — faz o parse de todos os .xml e .i3d do mod e extrai:
   erros de sintaxe, elemento raiz, contagem de elementos, dados do modDesc
   e as REFERÊNCIAS a arquivos (atributos e textos que parecem caminhos).
   Só extrai e guarda dados simples; nenhum DOM fica na memória depois.
   Os caminhos aqui são relativos à raiz do mod (a pasta do modDesc.xml).
   ====================================================================== */
const XmlAnalyzer = (() => {
  const tick = () => new Promise(r => setTimeout(r, 0));
  const stripBOM = s => s.replace(/^\uFEFF/, '');

  function decode(bytes){
    try { return {text: new TextDecoder('utf-8', {fatal: true}).decode(bytes), badEncoding: false}; }
    catch (e) { return {text: new TextDecoder('utf-8').decode(bytes), badEncoding: true}; }
  }

  function parse(text){
    const doc = new DOMParser().parseFromString(stripBOM(text).replace(/^\s+/, ''), 'application/xml');
    const err = doc.getElementsByTagName('parsererror')[0];
    if (err){
      const msg = err.textContent.replace(/\s+/g, ' ').trim();
      throw new Error(msg.length > 220 ? msg.slice(0, 220) + '…' : msg);
    }
    return doc;
  }

  const kids = el => Array.from(el.childNodes).filter(n => n.nodeType === 1);
  const childByTag = (el, tag) => kids(el).find(k => k.tagName === tag) || null;

  /* nome/descrição simples ou multilíngue (<name><en>..</en><pt>..</pt></name>): en, depois pt, depois o primeiro */
  function pickLang(el){
    if (!el) return '';
    const ks = kids(el);
    if (!ks.length) return el.textContent.trim();
    const pick = ks.find(k => k.tagName === 'en' && k.textContent.trim()) ||
                 ks.find(k => k.tagName === 'pt' && k.textContent.trim()) ||
                 ks.find(k => k.textContent.trim());
    return pick ? pick.textContent.trim() : '';
  }

  /* o valor parece um caminho de arquivo? (extensão conhecida, $data/$dataS/$moddir$) */
  function isRefLike(v){
    v = v.trim();
    if (!v || v.length > 300 || /[\r\n\t<>|"]/.test(v)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return false;            // URL (schema xsi etc.)
    if (PathUtils.isGameData(v) || /^\$moddir\$/i.test(v)) return true;
    return PathUtils.REF_EXT.test(v);
  }

  function analyzeDoc(doc, kind){
    const root = doc.documentElement;
    const info = {root: root.tagName, rootAttrs: {}, elementCounts: {}, refs: []};
    for (const a of Array.from(root.attributes))
      if (!/^xmlns(:|$)/.test(a.name) && !/^xsi:/.test(a.name)) info.rootAttrs[a.name] = a.value;

    const seen = new Set();
    const addRef = (raw, via, extra) => {
      const k = via + '\u0000' + raw; if (seen.has(k)) return; seen.add(k);
      info.refs.push(Object.assign({raw, via}, extra || {}));
    };
    const all = doc.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++){
      const el = all[i], tag = el.tagName;
      info.elementCounts[tag] = (info.elementCounts[tag] || 0) + 1;
      for (const a of Array.from(el.attributes)){
        if (/^xmlns(:|$)/.test(a.name) || /^xsi:/.test(a.name)) continue;
        if (a.name === 'filenamePrefix' && a.value.trim()) addRef(a.value.trim(), '@filenamePrefix', {prefix: true});
        else if (isRefLike(a.value)) addRef(a.value.trim(), '@' + a.name);
      }
      if (!el.firstElementChild){                                      // folha: o texto pode ser um caminho
        const t = el.textContent.trim();
        if (t && isRefLike(t)) addRef(t, '<' + tag + '>');
      }
    }

    // dados úteis para a análise de estrutura
    const sd = childByTag(root, 'storeData');
    if (sd) info.storeName = pickLang(childByTag(sd, 'name'));
    if (root.tagName === 'modDesc'){
      info.modDesc = {
        descVersion: root.getAttribute('descVersion') || '',
        version: (childByTag(root, 'version') || {textContent: ''}).textContent.trim(),
        author: (childByTag(root, 'author') || {textContent: ''}).textContent.trim(),
        title: pickLang(childByTag(root, 'title')),
        placeableTypes: Array.from(root.getElementsByTagName('type')).filter(t => t.parentNode && t.parentNode.tagName === 'placeableTypes').map(t => ({
          name: t.getAttribute('name') || '', parent: t.getAttribute('parent') || '',
          specializations: Array.from(t.childNodes).filter(n => n.nodeType === 1 && n.tagName === 'specialization').length
        })),
        storeItems: Array.from(root.getElementsByTagName('storeItem')).map(si => ({
          xmlFilename: (si.getAttribute('xmlFilename') || '').trim(), rootNode: si.getAttribute('rootNode') || ''
        })).filter(s => s.xmlFilename)
      };
    }
    return info;
  }

  async function analyze(zip, inventory, opts){
    opts = opts || {};
    const progress = opts.onProgress || (() => {});
    const targets = inventory.files.filter(f => f.inRoot && (f.ext === 'xml' || f.ext === 'i3d') && !PathUtils.isJunk(f.path));
    const files = [], errors = [], warnings = [];
    let modDesc = null, refCount = 0, i = 0;
    for (const f of targets){
      const rec = {path: f.rel, kind: f.ext, size: f.size, ok: false, error: null, root: null, rootAttrs: {}, elementCounts: {}, refs: []};
      try {
        const bytes = await ZipAnalyzer.readBytes(zip, f.path);
        const d = decode(bytes);
        if (d.badEncoding) warnings.push({path: f.rel, message: 'o arquivo não é UTF-8 válido (acentos podem aparecer errado no jogo)'});
        if (!stripBOM(d.text).trim()) throw new Error('arquivo vazio');
        Object.assign(rec, analyzeDoc(parse(d.text), f.ext));
        rec.ok = true;
        if (rec.modDesc && /^modDesc\.xml$/i.test(f.rel)) modDesc = rec.modDesc;
        refCount += rec.refs.length;
      } catch (e) {
        rec.error = e.message; errors.push({path: f.rel, message: e.message});
      }
      files.push(rec);
      if (++i % 25 === 0){ progress(i / targets.length, 'XML'); await tick(); }
    }
    return {
      files, errors, warnings, modDesc,
      stats: {xmlCount: files.filter(x => x.kind === 'xml').length, i3dCount: files.filter(x => x.kind === 'i3d').length,
              errorCount: errors.length, refCount}
    };
  }

  return {analyze, analyzeDoc, parse, decode, pickLang, isRefLike};
})();

/* ===== js/analysis/dependencyAnalyzer.js ===== */
/* ======================================================================
   DependencyAnalyzer — descobre, para cada referência achada nos XML/i3d,
   se o arquivo existe no ZIP. Resolve do jeito do jogo:
     • em .i3d: relativo à PASTA DO PRÓPRIO i3d (raiz do mod como alternativa);
     • em .xml: relativo à RAIZ do mod (pasta do XML como alternativa);
     • "\" e "/" valem igual; "../" é resolvido; maiúsculas só contam como
       diferença se não houver correspondência exata (caseMismatch).
   Status de cada referência:
     found     — o arquivo existe no ZIP (campo "to" = caminho real)
     missing   — não existe no ZIP
     gameData  — $data/… ou $dataS/… (arquivos do jogo base, nunca "ausentes")
     external  — $moddir$… (outro mod) — não dá para verificar aqui
   ====================================================================== */
const DependencyAnalyzer = (() => {
  function buildIndex(inventory){
    const exact = new Set(), lower = new Map(), base = new Map();
    for (const f of inventory.files){
      if (!f.inRoot) continue;
      exact.add(f.rel);
      const l = f.rel.toLowerCase();
      (lower.get(l) || lower.set(l, []).get(l)).push(f.rel);
      const b = PathUtils.basename(l);
      (base.get(b) || base.set(b, []).get(b)).push(f.rel);
    }
    return {exact, lower, base};
  }

  function candidates(from, kind, raw){
    const n = PathUtils.normalize(raw), dir = PathUtils.dirname(from);
    const inDir = {path: PathUtils.join(dir, n), by: 'fileDir'}, inRoot = {path: PathUtils.join('', n), by: 'root'};
    const list = kind === 'i3d' ? [inDir, inRoot] : [inRoot, inDir];
    const out = [];
    for (const c of list) if (c.path && !out.some(o => o.path === c.path)) out.push(c);
    return out;
  }

  function findIn(index, cands){
    for (const c of cands) if (index.exact.has(c.path)) return {to: c.path, by: c.by, caseMismatch: false};
    for (const c of cands){
      const hit = index.lower.get(c.path.toLowerCase());
      if (hit) return {to: hit[0], by: c.by, caseMismatch: true};
    }
    return null;
  }

  /* resolve uma referência. from = caminho (relativo à raiz) do arquivo que a cita */
  function resolve(index, from, kind, raw, via){
    const ref = {from, raw, normalized: PathUtils.normalize(raw), via, status: 'missing', to: null, matchedBy: null, caseMismatch: false};
    if (PathUtils.isGameData(raw)){ ref.status = 'gameData'; return ref; }
    if (/^\$moddir\$/i.test(raw)){ ref.status = 'external'; return ref; }

    if (via === '@filenamePrefix'){                                   // <l10n filenamePrefix="translations/translation"/>
      const cands = candidates(from, kind, ref.normalized), langs = [];
      for (const c of cands){
        const p = c.path.toLowerCase();
        for (const [low, orig] of index.lower){
          if (!low.startsWith(p + '_')) continue;
          const m = low.slice(p.length).match(/^_([a-z]{2})(?:[-_][a-z0-9]+)?\.xml$/);
          if (m && !langs.some(l => l.path === orig[0])) langs.push({path: orig[0], lang: m[1], by: c.by});
        }
      }
      ref.expected = (cands[0] ? cands[0].path : ref.normalized) + '_en.xml';
      if (langs.length){
        const pick = langs.find(l => l.lang === 'en') || langs[0];
        ref.status = 'found'; ref.to = pick.path; ref.matchedBy = pick.by; ref.langs = langs.map(l => l.lang);
        if (!langs.some(l => l.lang === 'en')) ref.note = 'sem _en.xml: o jogo usa o inglês como idioma de reserva';
      }
      return ref;
    }

    const cands = candidates(from, kind, raw);
    ref.expected = cands.length ? cands[0].path : ref.normalized;
    const hit = findIn(index, cands);
    if (hit){ ref.status = 'found'; ref.to = hit.to; ref.matchedBy = hit.by; ref.caseMismatch = hit.caseMismatch; }
    return ref;
  }

  /* sugestões para uma referência ausente: mesmo nome em outra pasta, ou mesma "raiz" com outra extensão */
  function similarTo(index, expected){
    const out = [], low = expected.toLowerCase(), b = PathUtils.basename(low);
    const stem = PathUtils.stripExt(low);
    for (const p of (index.base.get(b) || [])) out.push({path: p, why: 'mesmo nome em outra pasta'});
    for (const alt of ['dds', 'png']){
      const q = index.lower.get(stem + '.' + alt);
      if (q && !(PathUtils.extname(low) === alt)) out.push({path: q[0], why: 'existe com a extensão .' + alt});
    }
    return out.slice(0, 4);
  }

  function analyze(xml, inventory){
    const index = buildIndex(inventory);
    const refs = [];
    for (const f of xml.files) if (f.ok) for (const r of f.refs) refs.push(resolve(index, f.path, f.kind, r.raw, r.via));

    const summary = {total: refs.length, found: 0, missing: 0, gameData: 0, external: 0, caseMismatch: 0, distinctMissing: 0};
    const miss = new Map(), gd = new Map();
    for (const r of refs){
      summary[r.status]++;
      if (r.caseMismatch) summary.caseMismatch++;
      if (r.status === 'missing'){
        const k = (r.expected || r.normalized).toLowerCase();
        let g = miss.get(k);
        if (!g) miss.set(k, g = {raw: r.raw, normalized: r.normalized, expected: r.expected, count: 0, from: [], similar: similarTo(index, r.expected || r.normalized)});
        g.count++; if (g.from.length < 25) g.from.push({path: r.from, via: r.via});
      } else if (r.status === 'gameData'){
        const k = r.raw.toLowerCase();
        let g = gd.get(k);
        if (!g) gd.set(k, g = {raw: r.raw, count: 0, from: []});
        g.count++; if (g.from.length < 25) g.from.push({path: r.from, via: r.via});
      }
    }
    const missingGrouped = [...miss.values()].sort((a, b) => b.count - a.count || a.raw.localeCompare(b.raw));
    summary.distinctMissing = missingGrouped.length;
    const gameData = [...gd.values()].sort((a, b) => b.count - a.count || a.raw.localeCompare(b.raw));
    const caseIssues = refs.filter(r => r.caseMismatch).map(r => ({from: r.from, raw: r.raw, to: r.to}));
    return {refs, summary, missingGrouped, gameData, caseIssues, skippedFiles: xml.files.filter(f => !f.ok).map(f => f.path)};
  }

  return {analyze, resolve, buildIndex, candidates};
})();

/* ===== js/analysis/modStructureAnalyzer.js ===== */
/* ======================================================================
   ModStructureAnalyzer — monta o "mapa" do mod a partir do modDesc.xml:
     componentes   cada <storeItem> (veículo, placeable…), com nome, tipo,
                   .i3d e a lista de arquivos que dependem dele;
     shared        arquivos usados por 2+ componentes;
     auxiliaryXml  XML que não é componente (ex.: rodas) mas é usado;
     translations  arquivos de tradução ligados por <l10n filenamePrefix>;
     scripts       arquivos .lua;
     unassigned    arquivos do mod que nada no modDesc/componentes alcança.
   A dependência de um componente é o fecho transitivo das referências a
   partir do XML dele (xml → i3d → texturas/shapes…), sem atravessar para
   outro componente.
   ====================================================================== */
const ModStructureAnalyzer = (() => {
  const KIND_LABEL = {
    vehicle: 'Veículo / implemento',
    placeable: 'Placeable (construção)',
    handTool: 'Ferramenta de mão',
    missing: 'Item declarado, mas ausente no ZIP',
    invalid: 'XML com erro de sintaxe',
    other: 'Outro tipo de item'
  };
  const KIND_BY_TAG = {vehicle: 'vehicle', placeable: 'placeable', handTool: 'handTool'};
  const ASSET_CAP = 300;

  function analyze(inventory, xml, deps){
    const recByPath = new Map(xml.files.map(f => [f.path, f]));
    const refsFrom = new Map();
    for (const r of deps.refs) (refsFrom.get(r.from) || refsFrom.set(r.from, []).get(r.from)).push(r);
    const mdRel = inventory.modDescPath ? inventory.modDescPath.slice(inventory.rootPrefix.length) : null;
    const md = xml.modDesc;

    /* 1) componentes declarados no modDesc */
    const components = [], seenEntry = new Set();
    const mdRefs = mdRel ? (refsFrom.get(mdRel) || []) : [];
    for (const si of (md ? md.storeItems : [])){
      const ref = mdRefs.find(r => r.via === '@xmlFilename' && r.raw === si.xmlFilename);
      const found = !!(ref && ref.status === 'found');
      const entry = found ? ref.to : PathUtils.normalize(si.xmlFilename);
      if (seenEntry.has(entry.toLowerCase())) continue;
      seenEntry.add(entry.toLowerCase());
      const rec = found ? recByPath.get(entry) : null;
      let kind;
      if (!found) kind = 'missing';
      else if (!rec || !rec.ok) kind = rec && rec.error ? 'invalid' : 'other';
      else kind = KIND_BY_TAG[rec.root] || 'other';
      components.push({
        declared: si.xmlFilename, entry, found, rootNode: si.rootNode || '',
        kind, kindLabel: KIND_LABEL[kind] + (kind === 'other' && rec && rec.root ? ' (<' + rec.root + '>)' : ''),
        tag: rec ? rec.root : null,
        typeAttr: rec && rec.rootAttrs ? (rec.rootAttrs.type || '') : '',
        name: rec && rec.storeName ? rec.storeName : '',
        i3d: '', elementCounts: rec ? rec.elementCounts : {}, error: rec ? rec.error : null,
        assetCount: 0, assets: [], assetsTruncated: false, usesComponents: []
      });
    }
    const compEntries = new Set(components.filter(c => c.found).map(c => c.entry));

    /* 2) fecho de dependências de cada componente (e do modDesc) */
    function closure(start){
      const seen = new Set(), uses = new Set(), queue = [start];
      while (queue.length){
        const p = queue.shift();
        for (const r of (refsFrom.get(p) || [])){
          if (r.status !== 'found' || r.to === start || seen.has(r.to)) continue;
          if (compEntries.has(r.to) && start !== mdRel){ uses.add(r.to); continue; }
          if (compEntries.has(r.to)) continue;                     // modDesc → componente: não entra
          seen.add(r.to); queue.push(r.to);
        }
      }
      return {seen, uses};
    }

    const usedBy = new Map();                                      // arquivo -> componentes que o alcançam
    const assigned = new Set(compEntries);
    for (const c of components){
      if (!c.found) continue;
      const own = refsFrom.get(c.entry) || [];
      const i3dRef = own.find(r => /\.i3d$/i.test(r.raw) && r.via === '<filename>') || own.find(r => /\.i3d$/i.test(r.raw));
      if (i3dRef) c.i3d = i3dRef.status === 'found' ? i3dRef.to : (i3dRef.status === 'gameData' ? i3dRef.raw : i3dRef.normalized);
      const {seen, uses} = closure(c.entry);
      c.usesComponents = [...uses].sort();
      const list = [...seen].sort();
      c.assetCount = list.length; c.assets = list.slice(0, ASSET_CAP); c.assetsTruncated = list.length > ASSET_CAP;
      for (const f of list){
        (usedBy.get(f) || usedBy.set(f, []).get(f)).push(c.entry);
        assigned.add(f);
      }
    }
    const mdClosure = mdRel ? closure(mdRel).seen : new Set();
    const mdOnly = new Set();
    for (const f of mdClosure){ assigned.add(f); (usedBy.get(f) || usedBy.set(f, []).get(f)).push(mdRel); mdOnly.add(f); }

    /* 3) arquivos compartilhados entre componentes */
    const sharedDetail = [];
    for (const [f, by] of usedBy){
      const comps = by.filter(x => x !== mdRel);
      if (comps.length > 1) sharedDetail.push({path: f, usedBy: comps.sort()});
    }
    sharedDetail.sort((a, b) => b.usedBy.length - a.usedBy.length || a.path.localeCompare(b.path));
    const shared = sharedDetail.map(s => s.path);

    /* 4) traduções (todas as línguas ao lado do arquivo apontado por filenamePrefix) */
    const translations = [], trSeen = new Set();
    for (const r of deps.refs){
      if (r.via !== '@filenamePrefix' || r.status !== 'found') continue;
      const prefix = r.to.toLowerCase().replace(/_[a-z]{2}(?:[-_][a-z0-9]+)?\.xml$/, '');
      for (const f of inventory.files){
        if (!f.inRoot) continue;
        const m = f.rel.toLowerCase().startsWith(prefix + '_') && f.rel.toLowerCase().slice(prefix.length).match(/^_([a-z]{2})(?:[-_][a-z0-9]+)?\.xml$/);
        if (m && !trSeen.has(f.rel)){ trSeen.add(f.rel); translations.push({path: f.rel, lang: m[1]}); assigned.add(f.rel); }
      }
    }

    /* 5) scripts Lua */
    const scripts = inventory.files.filter(f => f.inRoot && f.ext === 'lua').map(f => ({
      path: f.rel, referencedBy: [...new Set(deps.refs.filter(r => r.status === 'found' && r.to === f.rel).map(r => r.from))].sort()
    }));

    /* 6) XML auxiliar: XML usado por alguém, que não é modDesc, componente nem tradução */
    const auxiliaryXml = [];
    for (const f of xml.files){
      if (f.kind !== 'xml' || f.path === mdRel || compEntries.has(f.path) || trSeen.has(f.path)) continue;
      const by = usedBy.get(f.path);
      if (by) auxiliaryXml.push({path: f.path, root: f.root, usedBy: [...new Set(by)].sort()});
    }
    auxiliaryXml.sort((a, b) => a.path.localeCompare(b.path));

    /* 7) arquivos do mod que nada alcança */
    const unassigned = inventory.files
      .filter(f => f.inRoot && f.rel !== mdRel && !PathUtils.isJunk(f.path) && !assigned.has(f.rel))
      .map(f => f.rel).sort();

    const counts = {vehicle: 0, placeable: 0, handTool: 0, other: 0, missing: 0, invalid: 0};
    for (const c of components) counts[c.kind]++;

    return {hasModDesc: !!inventory.hasModDesc, modDescOk: !!md, modDescRel: mdRel, modDesc: md, components, counts,
            shared, sharedDetail, auxiliaryXml, translations, scripts, unassigned};
  }

  return {analyze, KIND_LABEL};
})();

/* ===== js/analysis/modComparator.js ===== */
/* ======================================================================
   ModComparator — compara dois mods (ex.: o FS22 original × a versão FS20
   que alguém já fez) usando só os inventários. Pareia, nesta ordem:
     1) mesmo caminho (ignora maiúsculas; marca se só a caixa difere);
     2) mesmo caminho sem a extensão, com extensão diferente
        (o caso típico: textura .dds no FS22 ↔ .png no FS20).
   O resto vai para "só no A" / "só no B". Compara nomes e tamanhos —
   não o conteúdo, que muda de propósito numa conversão.
   ====================================================================== */
const ModComparator = (() => {
  const invOf = x => (x && x.inventory) ? x.inventory : x;

  function listOf(inv){
    return inv.files.filter(f => f.inRoot && !PathUtils.isJunk(f.path))
      .map(f => ({path: f.rel, size: f.size, ext: f.ext, low: PathUtils.lower(f.rel)}))
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  const push = (map, k, v) => (map.get(k) || map.set(k, []).get(k)).push(v);

  function compare(a, b){
    const A = listOf(invOf(a)), B = listOf(invOf(b));
    const matches = [], usedB = new Set(), usedA = new Set();

    // 1) mesmo caminho
    const bByLow = new Map(); for (const f of B) push(bByLow, f.low, f);
    for (const fa of A){
      const q = bByLow.get(fa.low); if (!q) continue;
      const fb = q.find(x => !usedB.has(x)); if (!fb) continue;
      usedA.add(fa); usedB.add(fb);
      const caseOnly = fa.path !== fb.path;
      matches.push({a: fa.path, b: fb.path, kind: caseOnly ? 'case' : 'same', sizeA: fa.size, sizeB: fb.size,
                    note: caseOnly ? 'só maiúsculas/minúsculas diferem' : (fa.size === fb.size ? 'idêntico em tamanho' : 'tamanho diferente')});
    }
    // 2) mesmo caminho sem extensão, extensão diferente
    const bByStem = new Map(); for (const f of B) if (!usedB.has(f)) push(bByStem, PathUtils.stripExt(f.low), f);
    for (const fa of A){
      if (usedA.has(fa)) continue;
      const q = bByStem.get(PathUtils.stripExt(fa.low)); if (!q) continue;
      const fb = q.find(x => !usedB.has(x) && x.ext !== fa.ext); if (!fb) continue;
      usedA.add(fa); usedB.add(fb);
      matches.push({a: fa.path, b: fb.path, kind: 'ext', sizeA: fa.size, sizeB: fb.size,
                    note: 'extensão diferente (' + (fa.ext || '—') + ' ↔ ' + (fb.ext || '—') + ')'});
    }
    const onlyA = A.filter(f => !usedA.has(f)).map(f => ({path: f.path, size: f.size}));
    const onlyB = B.filter(f => !usedB.has(f)).map(f => ({path: f.path, size: f.size}));
    const count = k => matches.filter(m => m.kind === k).length;
    return {
      matches, onlyA, onlyB,
      summary: {totalA: A.length, totalB: B.length, same: count('same'), caseOnly: count('case'), extDiff: count('ext'),
                sizeDiff: matches.filter(m => m.kind === 'same' && m.sizeA !== m.sizeB).length,
                onlyA: onlyA.length, onlyB: onlyB.length}
    };
  }

  return {compare};
})();

/* ===== js/analysis/conversionReport.js ===== */
/* ======================================================================
   ConversionReport — transforma o resultado das análises em uma lista de
   achados {level, code, message, path?}, com níveis:
     err  problema que quase certamente impede o mod de carregar
     warn algo que merece atenção / pode quebrar
     inf  informação
     ok   verificação que passou
   Também converte o relatório do conversor ([['ok','msg'], …]) para o mesmo formato.
   ====================================================================== */
const ConversionReport = (() => {
  const DISCLAIMER = 'A análise estrutural não garante que o mod funcione no jogo: ela só detecta problemas visíveis nos arquivos ' +
                     '(referências, formatos, estrutura). Teste sempre no jogo.';
  const MAX_LISTED = 40;

  function make(){
    const entries = [];
    const add = (level, code, message, path) => { const e = {level, code, message}; if (path) e.path = path; entries.push(e); };
    return {entries, add};
  }
  const count = entries => {
    const c = {err: 0, warn: 0, inf: 0, ok: 0};
    for (const e of entries) c[e.level] = (c[e.level] || 0) + 1;
    return c;
  };
  const list = (arr, n) => arr.slice(0, n || 3).join(', ') + (arr.length > (n || 3) ? '…' : '');

  function build(a){
    const {inventory: inv, xml, dependencies: dep, structure: st, binary: bin} = a;
    const r = make();

    /* --- estrutura do ZIP --- */
    if (!inv.hasModDesc) r.add('err', 'no-moddesc', 'modDesc.xml não foi encontrado no ZIP — sem ele o jogo não reconhece o mod.');
    if (inv.modDescCandidates.length > 1)
      r.add('warn', 'multi-moddesc', inv.modDescCandidates.length + ' arquivos modDesc.xml no ZIP; a raiz do mod é a do primeiro (' + inv.modDescPath + ').');
    if (inv.totals.outsideRootCount){
      const out = inv.files.filter(f => !f.inRoot);
      r.add('inf', 'outside-root', inv.totals.outsideRootCount + ' arquivo(s) fora da pasta do mod (ex.: ' + list(out.map(f => f.path)) + ') — ignorados na conversão.');
    }
    for (const s of inv.suspicious){
      if (s.code === 'junk') continue;                                        // lixo vai agrupado, abaixo
      r.add(s.code === 'traversal' ? 'err' : 'warn', 'suspicious-' + s.code, s.message, s.path);
    }
    const junk = inv.suspicious.filter(s => s.code === 'junk');
    if (junk.length) r.add('inf', 'junk', junk.length + ' arquivo(s) de lixo de sistema (ex.: ' + list(junk.map(j => j.path)) + ') — podem ser removidos.');
    for (const d of inv.duplicates.paths)
      r.add('warn', 'dup-path', 'Caminhos que só diferem em maiúsculas/minúsculas: ' + d.paths.join(' × ') + ' (no Android/Linux são arquivos diferentes; no Windows um sobrescreve o outro).');
    if (inv.duplicates.content.length){
      const wasted = inv.duplicates.content.reduce((s, g) => s + g.wasted, 0);
      r.add('inf', 'dup-content', inv.duplicates.content.length + ' grupo(s) de arquivos idênticos desperdiçam ' + PathUtils.formatBytes(wasted) +
        ' (maior grupo: ' + inv.duplicates.content[0].paths.length + ' cópias de ' + PathUtils.basename(inv.duplicates.content[0].paths[0]) + ').');
    }

    /* --- XML --- */
    for (const e of xml.errors) r.add('err', 'xml-error', 'XML inválido: ' + e.message, e.path);
    for (const w of xml.warnings) r.add('warn', 'xml-warning', w.message, w.path);

    /* --- referências --- */
    const miss = dep.missingGrouped;
    miss.slice(0, MAX_LISTED).forEach(m => {
      const from = m.from.slice(0, 2).map(f => f.path).join(', ') + (m.from.length > 2 ? '…' : '');
      const hint = m.similar.length ? ' Parecido no ZIP: ' + m.similar.map(s => s.path + ' (' + s.why + ')').join('; ') + '.' : '';
      r.add('warn', 'missing-ref', 'Arquivo citado, mas ausente no ZIP: "' + m.raw + '" (citado em ' + from + (m.count > 1 ? '; ' + m.count + ' vezes' : '') + ').' + hint, m.from[0] && m.from[0].path);
    });
    if (miss.length > MAX_LISTED) r.add('warn', 'missing-ref-more', '…e mais ' + (miss.length - MAX_LISTED) + ' arquivo(s) ausente(s) (veja a aba Ausentes).');
    if (!miss.length && dep.summary.total) r.add('ok', 'refs-ok', 'Todas as ' + (dep.summary.total - dep.summary.gameData - dep.summary.external) + ' referências a arquivos do mod existem no ZIP.');
    if (dep.summary.caseMismatch)
      r.add('warn', 'case-mismatch', dep.summary.caseMismatch + ' referência(s) só batem ignorando maiúsculas/minúsculas (ex.: ' +
        list(dep.caseIssues.map(c => '"' + c.raw + '" → ' + c.to), 2) + '). Funciona no Windows; pode falhar em Android/Linux.');
    if (dep.skippedFiles.length) r.add('warn', 'refs-skipped', 'Referências de ' + dep.skippedFiles.length + ' arquivo(s) com XML inválido não puderam ser verificadas.');
    for (const x of dep.refs) if (x.note) r.add('warn', 'ref-note', x.note + ' (' + x.raw + ')', x.from);

    /* --- estrutura do mod --- */
    const ptypes = {};
    for (const t of ((xml.modDesc && xml.modDesc.placeableTypes) || [])) ptypes[t.name] = {parent: t.parent, specializations: t.specializations};
    for (const c of st.components){
      if (c.kind !== 'placeable') continue;
      const ti = PlaceableConverter.typeInfo(c.typeAttr, ptypes);
      if (ti.simple) r.add('inf', 'placeable-simple', c.entry + ': placeable simples (type "' + c.typeAttr + '") — o conversor tenta convertê-lo (experimental, sem validação no jogo).', c.entry);
      else r.add('warn', 'placeable', c.entry + ': placeable não convertível automaticamente — ' + ti.reason + '. O arquivo é copiado como está e provavelmente não vai funcionar no FS20/FS19.', c.entry);
    }
    if (st.unassigned.length) r.add('inf', 'unassigned', st.unassigned.length + ' arquivo(s) que nada no modDesc/componentes usa (ex.: ' + list(st.unassigned) + ').');
    if (st.translations.length === 0 && inv.hasModDesc && xml.modDesc) r.add('inf', 'no-l10n', 'Nenhum arquivo de tradução ligado por <l10n filenamePrefix>.');

    /* --- binários (análise profunda) --- */
    if (bin){
      const sh = bin.shapes.filter(s => s.needsConversion);
      if (sh.length) r.add('warn', 'shapes-v7', sh.length + ' arquivo(s) .shapes em versão ' + [...new Set(sh.map(s => s.version))].join('/') +
        ' (FS22): o FS20/FS19 usam v5 — ative "Converter .shapes v7 → v5" ou reexporte no GIANTS Editor. Ex.: ' + list(sh.map(s => s.path), 3) + '.');
      for (const s of bin.shapes) if (!s.supported) r.add('warn', 'shapes-unsupported', s.path + ': ' + s.reason, s.path);
      for (const d of bin.dds) if (!d.decodable) r.add('warn', 'dds-undecodable', d.path + ': ' + d.reason, d.path);
      if (bin.summary.ddsNpot) r.add('inf', 'dds-npot', bin.summary.ddsNpot + ' textura(s) DDS com dimensões que não são potência de 2 (ex.: ' +
        list(bin.dds.filter(d => d.npot).map(d => d.path + ' ' + d.width + '×' + d.height), 2) + ').');
      for (const e of bin.errors) r.add('warn', 'binary-read', 'Não foi possível ler o cabeçalho: ' + e.message, e.path);
    }

    r.add('inf', 'disclaimer', DISCLAIMER);
    return {entries: r.entries, counts: count(r.entries)};
  }

  /* relatório do conversor ([nível, texto]) -> mesmo formato */
  function fromLegacy(rep){
    const entries = rep.map(([level, message]) => ({level, code: 'convert', message}));
    return {entries, counts: count(entries)};
  }

  return {build, fromLegacy, DISCLAIMER};
})();

/* ===== js/engine/conversionEngine.js ===== */
/* ======================================================================
   ConversionEngine — ponto único de entrada para a interface:
     analyze(file, {deep, onProgress})  → inventário + XML + referências + estrutura + binários + relatório
     verify(jszip)                      → mesma análise, no ZIP convertido (já em memória)
     compare(a, b)                      → comparação de dois mods
     listConverters() / convert(id, …)  → conversores registrados (hoje: fs22-to-fs20)
   Nada aqui altera o ZIP de entrada.
   ====================================================================== */
const ConversionEngine = (() => {
  const converters = new Map();
  const postProcessors = [];

  function register(def){
    if (!def || !def.id || typeof def.convert !== 'function') throw new Error('conversor inválido');
    converters.set(def.id, def);
  }
  const listConverters = () => [...converters.values()].map(({id, label, from, to}) => ({id, label, from, to}));
  async function convert(id, file, opts, onProgress){
    const c = converters.get(id);
    if (!c) throw new Error('conversor desconhecido: ' + id);
    return c.convert(file, opts, onProgress);
  }

  /* input: File/Blob/ArrayBuffer/Uint8Array ou JSZip. Devolve só dados puros (sem o ZIP). */
  async function analyze(input, opts){
    opts = opts || {};
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const prog = opts.onProgress || (() => {});
    const stage = (from, to, label) => (p, l) => prog(from + (to - from) * p, l || label);
    let zip = await ZipAnalyzer.open(input);
    try {
      const inventory = await ZipAnalyzer.inventory(zip, {onProgress: stage(0, 0.35, 'Inventário')});
      const xml = await XmlAnalyzer.analyze(zip, inventory, {onProgress: stage(0.35, 0.6, 'XML')});
      const dependencies = DependencyAnalyzer.analyze(xml, inventory);
      const structure = ModStructureAnalyzer.analyze(inventory, xml, dependencies);
      let binary = null;
      if (opts.deep) binary = await BinaryInspector.inspect(zip, inventory, {onProgress: stage(0.6, 0.95, 'Binários')});
      const report = ConversionReport.build({inventory, xml, dependencies, structure, binary});
      prog(1, 'Concluído');
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      return {inventory, xml, dependencies, structure, binary, report, meta: {deep: !!opts.deep, durationMs: Math.round(now - t0)}};
    } finally {
      zip = null;                                                     // solta o handle do ZIP
    }
  }

  const verify = (zip, opts) => analyze(zip, Object.assign({deep: true}, opts || {}));
  const compare = (a, b) => ModComparator.compare(a, b);

  register({id: 'fs22-to-fs20', label: 'FS22 → FS19', from: 'FS22', to: 'FS19',
            convert: async (file, opts, onProgress) => {
              const r = await FS22toFS20.convert(file, opts, onProgress);
              if (opts && opts.convertPlaceables) await PlaceableConverter.apply(r);   // pós-processa placeables simples (experimental)
              if (!opts || opts.autoWheelSwap !== false){
                for (const fn of postProcessors) await fn(r, opts || {});
                const legacy = (typeof globalThis !== 'undefined') && globalThis.FS22WheelAuto;   // compatível com wheel-auto-engine.js
                if (legacy && !postProcessors.includes(legacy.apply)) await legacy.apply(r);
              }
              await finalizeShapes(r);
              return r;
            }});

  /* Validação final obrigatória: roda depois de todos os pós-processadores, inclusive biblioteca de rodas. */
  async function finalizeShapes(result){
    const zip = result && result.zip;
    if (!zip || !zip.files) return;
    const names = Object.keys(zip.files).filter(name => !zip.files[name].dir && /\.shapes$/i.test(name));
    const failures = [];
    let converted = 0;
    for (const name of names){
      try {
        const original = new Uint8Array(await zip.file(name).async('uint8array'));
        const version = original[0];
        const conversion = ShapesConverter.convert(original);
        const finalData = conversion.data;
        if (conversion.converted) {
          zip.file(name, finalData);
          converted++;
          (conversion.rep || []).forEach(([level, message]) => result.report.push([level, name + ': biblioteca/etapa final — ' + message]));
        }
        const finalVersion = finalData[0];
        if (finalVersion > 5) throw new Error('permaneceu na versão v' + finalVersion + ' (máximo permitido: v5)');
        if (finalVersion < 4) throw new Error('versão v' + finalVersion + ' não reconhecida');
        const decoded = ShapesConverter.decrypt(finalData);
        if (!decoded.entities.length) throw new Error('arquivo sem entidades válidas');
        if (version <= 5 && !conversion.converted) {
          result.report.push(['ok', name + ': SHAPES v' + finalVersion + ' validado após inclusão da biblioteca']);
        }
      } catch (error) {
        failures.push(name + ' (' + (error && error.message ? error.message : 'falha desconhecida') + ')');
      }
    }
    result.report.push([failures.length ? 'err' : 'ok',
      'Validação FINAL de SHAPES após a biblioteca: ' + (names.length - failures.length) + '/' + names.length +
      ' arquivo(s) válidos em v5 ou inferior' + (converted ? '; ' + converted + ' convertido(s) nesta etapa' : '') + '.']);
    if (failures.length) {
      failures.forEach(item => result.report.push(['err', 'SHAPES incompatível no ZIP final: ' + item]));
      throw new Error('Conversão interrompida: ' + failures.length + ' arquivo(s) SHAPES da saída final não puderam ser convertidos/validados para FS19. Consulte o relatório.');
    }
  }

  /* Pós-processadores: funções async (resultado, opções) chamadas depois da conversão (ex.: troca automática de rodas). */
  const addPostProcessor = fn => { if (typeof fn !== 'function') throw new Error('pós-processador inválido'); postProcessors.push(fn); };

  /* Perfil FS22 → FS19: o que a interface do Conversor FS usa. */
  const FS19_PROFILE = {descVersion: 40, halveTextures: false, addShader: false, convertShapes: true,
                        convertPlaceables: false, keepDDS: true, fs19Struct: true, autoWheelSwap: true, target: 'fs19'};
  const convertToFS19 = (file, opts, onProgress) => convert('fs22-to-fs20', file, Object.assign({}, FS19_PROFILE, opts || {}), onProgress);


  async function recalculateTransmission(result, wheelRadius){
    const radius = Number(wheelRadius);
    if (!(radius > 0) || !result || !result.zip || !Array.isArray(result.transmissionData)) return 0;
    let updated = 0;
    for (const item of result.transmissionData) {
      const file = result.zip.file(item.file);
      if (!file) continue;
      const text = await file.async('string');
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) continue;
      const transmissions = Array.from(doc.getElementsByTagName('transmission'));
      const tr = transmissions[item.index];
      if (!tr || !item.vF) continue;
      const ratio = speed => item.maxRpm / ((speed / 3.6) / (2 * Math.PI * radius) * 60);
      tr.setAttribute('minForwardGearRatio', ratio(item.vF).toFixed(2));
      tr.setAttribute('maxForwardGearRatio', '200');
      tr.setAttribute('minBackwardGearRatio', (item.vB > 0 ? ratio(item.vB) : ratio(item.vF) * 7.3).toFixed(2));
      tr.setAttribute('maxBackwardGearRatio', '200');
      result.zip.file(item.file, new XMLSerializer().serializeToString(doc));
      result.report.push(['ok', item.file + ': transmissão recalculada com raio real de roda ' + radius.toFixed(3) + ' m (incluindo roda da biblioteca).']);
      updated++;
    }
    return updated;
  }
  return {register, listConverters, convert, convertToFS19, FS19_PROFILE, addPostProcessor, analyze, verify, compare, finalizeShapes, recalculateTransmission};
})();

/* exporta os modulos para outros scripts / bundlers */
if (typeof globalThis !== 'undefined') Object.assign(globalThis, {ConversionEngine, FS22toFS20, ShapesConverter, ZipAnalyzer, XmlAnalyzer, DependencyAnalyzer, ModStructureAnalyzer, BinaryInspector, ConversionReport, ModComparator, PlaceableConverter, PathUtils});
if (typeof module !== 'undefined' && module.exports) module.exports = {ConversionEngine, FS22toFS20, ShapesConverter};
