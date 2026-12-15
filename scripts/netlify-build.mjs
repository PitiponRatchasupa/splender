import {spawnSync} from 'node:child_process';
import {cp,mkdir,rm} from 'node:fs/promises';
import {dirname,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const npm=process.env.npm_execpath;
if(!npm)throw Error('Run this build using npm run build:netlify');
for(const task of ['typecheck','build']){
  const result=spawnSync(process.execPath,[npm,'run',task],{cwd:root,stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}
const output=resolve(root,'dist/netlify');
const inside=relative(root,output);
if(!inside||inside.startsWith('..')||isAbsolute(inside))throw Error('Output must stay inside the project');
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
await Promise.all([
  cp(resolve(root,'public/index.html'),resolve(output,'index.html')),
  cp(resolve(root,'public/style.css'),resolve(output,'style.css')),
  cp(resolve(root,'public/build/app.js'),resolve(output,'app.js')),
  cp(resolve(root,'public/build/app.css'),resolve(output,'fonts.css')),
  cp(resolve(root,'public/build/fonts'),resolve(output,'fonts'),{recursive:true}),
  cp(resolve(root,'public/assets'),resolve(output,'assets'),{recursive:true})
]);
console.log('Netlify publish directory: dist/netlify');
