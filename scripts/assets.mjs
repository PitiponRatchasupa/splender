import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { artwork } from '../src/assets.ts';

async function normalizeCoin(source) {
  const {data,info:{width,height}}=await sharp(source).extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      if(data[y*width+x]<32)continue;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if(right<left)throw new Error('Empty coin artwork: '+source);
  const pad=Math.round(Math.max(right-left,bottom-top)*.025);
  left=Math.max(0,left-pad);top=Math.max(0,top-pad);
  right=Math.min(width-1,right+pad);bottom=Math.min(height-1,bottom+pad);
  return sharp(source).extract({left,top,width:right-left+1,height:bottom-top+1})
    .resize(192,192,{fit:'contain',background:'#00000000'});
}

for (const [key, name] of Object.entries(artwork)) {
  const source = join('assets', name);
  const target = join('public', 'assets', key + '.webp');
  const metadata = await sharp(source).metadata();
  const stats = await sharp(source).resize({ width:180 }).stats();
  const channel = metadata.hasAlpha ? stats.channels.at(-1) : undefined;
  await mkdir(dirname(target), { recursive:true });
  const image=key.startsWith('gems')&&metadata.hasAlpha
    ? await normalizeCoin(source)
    : sharp(source).resize({width:key.startsWith('gems')?192:key.startsWith('cards')?720:1920,withoutEnlargement:true});
  await image.webp({quality:85}).toFile(target);
  console.log(JSON.stringify({name,width:metadata.width,height:metadata.height,alpha:channel ? [channel.min,channel.max] : null,
    dominant:stats.dominant,original:(await stat(source)).size,webp:(await stat(target)).size}));
}
