import fs from 'node:fs';
import path from 'node:path';

const copies = [
  ['nodes/DeCadre/decadre.svg', 'dist/nodes/DeCadre/decadre.svg'],
  ['nodes/DeCadre/decadre.dark.svg', 'dist/nodes/DeCadre/decadre.dark.svg'],
  ['nodes/DeCadre/DeCadre.node.json', 'dist/nodes/DeCadre/DeCadre.node.json'],
];

for (const [srcRel, dstRel] of copies) {
  const src = path.resolve(srcRel);
  const dst = path.resolve(dstRel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
console.log(`Copied ${copies.length} node assets into dist/`);
