// Gera dist/conversor-shapes-10-para-7.html (arquivo único, offline).
const fs = require('fs'), path = require('path'), root = __dirname;
const engine = ['keytable', 'container', 'shape', 'scene', 'converter', 'mod', 'zip'].map(m => fs.readFileSync(path.join(root, 'src', m + '.js'), 'utf8')).join('\n');
if (/<\/script/i.test(engine)) throw new Error('o motor não pode conter </script');
const html = fs.readFileSync(path.join(root, 'src', 'ui.html'), 'utf8').replace('/*ENGINE*/', () => engine);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'conversor-shapes-10-para-7.html'), html);
console.log(html.length, 'bytes');
