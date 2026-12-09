import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const contentTypes = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
};
const embeddedAssets = new Map();

function assetURL(url) {
  if (!embeddedAssets.has(url)) {
    const type = contentTypes[path.extname(url)];
    if (!type) throw new Error(`Unsupported embedded asset: ${url}`);
    const content = readFile(path.join(root, 'public', url));
    embeddedAssets.set(url, content.then((file) => `data:${type};base64,${file.toString('base64')}`));
  }
  return embeddedAssets.get(url);
}

const bundle = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
});
let html = await readFile(path.join(root, 'src/page.html'), 'utf8');

for (const match of html.matchAll(/<link rel="stylesheet" href="(\/src\/[a-z.-]+\.css)">/g)) {
  let css = await readFile(path.join(root, match[1]), 'utf8');
  for (const url of css.matchAll(/url\(['"]?(\/(?:images|fonts)\/[^)'" ]+)['"]?\)/g)) {
    css = css.replace(url[0], `url("${await assetURL(url[1])}")`);
  }
  html = html.replace(match[0], () => `<style>${css}</style>`);
}

for (const match of html.matchAll(/src="(\/images\/[^"]+)"/g)) {
  html = html.replace(match[0], `src="${await assetURL(match[1])}"`);
}

const js = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
html = html.replace('<script type="module" src="/src/main.js"></script>', () => `<script type="module">${js}</script>`);

await mkdir(path.join(root, 'dist'), { recursive: true });
await writeFile(path.join(root, 'index.html'), html);
await writeFile(path.join(root, 'dist/index.html'), html);
console.log(`Built standalone index.html: ${Math.round(Buffer.byteLength(html) / 1024)} KB. All fonts, images and 3D code embedded.`);
