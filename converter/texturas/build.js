// Gera dist/conversor-fs20.html (arquivo único, sem dependências).
const fs = require('fs'), path = require('path'), root = __dirname;
const engine = ['dds', 'bptc', 'astc', 'image', 'pipeline', 'mod'].map(m => fs.readFileSync(path.join(root, 'src', m + '.js'), 'utf8')).join('\n');
if (/<\/script/i.test(engine)) throw new Error('o motor não pode conter </script');
const html = fs.readFileSync(path.join(root, 'src', 'ui.html'), 'utf8').replace('/*ENGINE*/', () => engine);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'conversor-fs20.html'), html);
console.log('dist/conversor-fs20.html', html.length, 'bytes');
