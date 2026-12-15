import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const source = fs.readFileSync(path.join(root, 'src/ui.html'), 'utf8');
const modules = ['dds','bptc','astc','image','pipeline','mod'];
const bundled = modules.map(name => `// ${name}.js\n${fs.readFileSync(path.join(root, 'src', `${name}.js`), 'utf8')}`).join('\n');
const output = source.replace('/*__CONVERSOR_FS_MODULES__*/', bundled);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/conversor-fs20.html'), output);
console.log(`dist/conversor-fs20.html ${Buffer.byteLength(output)} bytes`);
