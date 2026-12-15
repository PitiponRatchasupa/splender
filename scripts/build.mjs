import {build} from 'esbuild';
await build({
  entryPoints:['src/app.tsx'],
  bundle:true,
  minify:true,
  loader:{'.woff2':'file','.woff':'file'},
  assetNames:'fonts/[name]-[hash]',
  jsx:'automatic',
  outfile:'public/build/app.js',
  target:['es2022'],
});

