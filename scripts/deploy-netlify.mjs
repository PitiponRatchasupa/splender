import {spawnSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const npm=process.env.npm_execpath;
const cli=resolve(root,'node_modules/netlify-cli/bin/run.js');
const args=process.argv.slice(2);
const checkOnly=args.includes('--check')||process.env.npm_config_check==='true';
const draft=args.includes('--draft')||process.env.npm_config_draft==='true';
const forwarded=args.filter(arg=>!['--check','--draft'].includes(arg));
if(!npm)throw Error('Use npm run deploy:netlify');
if(args.some(arg=>/^--auth(?:=|$)/.test(arg)))throw Error('Use netlify login or NETLIFY_AUTH_TOKEN instead of passing a token on the command line');
function run(entry,arguments_){
  const result=spawnSync(process.execPath,[entry,...arguments_],{cwd:root,stdio:'inherit',env:process.env});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}
if(!checkOnly){
  const status=spawnSync(process.execPath,[cli,'status','--json'],{cwd:root,encoding:'utf8',env:process.env});
  let loggedIn=false;
  try{loggedIn=JSON.parse(status.stdout).loggedIn===true;}catch{ /* CLI errors are handled below. */ }
  if(!loggedIn){
    console.error('Netlify login is required. Run npm run netlify:login, then npm run netlify:create (new site) or npm run netlify:link (existing site).');
    process.exit(1);
  }
}
run(npm,['test']);
run(npm,['run','test:netlify']);
if(checkOnly){
  run(cli,['build','--offline']);
  console.log('Netlify checks and function packaging passed. No deploy was created.');
}else{
  run(cli,['deploy',...(draft?[]:['--prod']),'--context',draft?'deploy-preview':'production',...forwarded]);
}
