import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const bundle=await build({entryPoints:[path.join(root,'src/main.js')],bundle:true,format:'esm',target:'es2020',minify:true,write:false,legalComments:'none'});
let css=await readFile(path.join(root,'src/style.css'),'utf8');
const urls=[...css.matchAll(/url\(['"]?(\/(?:images|fonts)\/[^)'" ]+)['"]?\)/g)];
for(const m of urls){const file=path.join(root,'public',m[1]);const type=m[1].endsWith('.ttf')?'font/ttf':m[1].endsWith('.png')?'image/png':'image/jpeg';const data=await readFile(file);css=css.replaceAll(m[0],`url("data:${type};base64,${data.toString('base64')}")`);}
let html=await readFile(path.join(root,'src/page.html'),'utf8');
for(const m of [...html.matchAll(/src="(\/images\/[^"]+)"/g)]){const data=await readFile(path.join(root,'public',m[1]));html=html.replace(m[0],`src="data:image/png;base64,${data.toString('base64')}"`);}
html=html.replace('<link rel="stylesheet" href="/src/style.css">','<style>'+css+'</style>');
const js=bundle.outputFiles[0].text.replaceAll('</script','<\\/script');
html=html.replace('<script type="module" src="/src/main.js"></script>',()=>'<script type="module">'+js+'</script>');
await writeFile(path.join(root,'index.html'),html);await mkdir(path.join(root,'dist'),{recursive:true});await writeFile(path.join(root,'dist/index.html'),html);
console.log('Built standalone index.html: '+Math.round(Buffer.byteLength(html)/1024)+' KB. All fonts, images and 3D code embedded.');
