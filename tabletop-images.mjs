import sharp from 'sharp';
import {mkdtemp,readFile,readdir,open,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {bad} from './public/tabletop-model.mjs';

// No full-sized browser canvas or raw pixel buffer. libvips reads scanlines from disk.
sharp.cache({memory:24,files:12,items:24});
sharp.concurrency(1);
export const MAX_SOURCE_BYTES=160*1024*1024;
export const imageOptions={limitInputPixels:160000000,limitInputChannels:4,sequentialRead:true,failOn:'warning'};
export async function prepareMedia(input,kind){
 const dir=await mkdtemp(join(tmpdir(),'aerda-image-'));
 try{
  let header;
  if(typeof input==='string'){const file=await open(input,'r');try{header=Buffer.alloc(32);const r=await file.read(header,0,32,0);header=header.subarray(0,r.bytesRead);}finally{await file.close();}}
  else header=Buffer.from(input).subarray(0,32);
  const png=header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpeg=header[0]===255&&header[1]===216&&header[2]===255,webp=header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP';
  if(!png&&!jpeg&&!webp)bad(400,'Нужна картинка PNG, JPEG или WebP');
  const m=await sharp(input,imageOptions).metadata();
  if(!['jpeg','png','webp'].includes(m.format)||m.pages>1)bad(400,'Нужна статичная картинка PNG, JPEG или WebP');
  const min=kind==='token'?32:256;
  if(!m.width||!m.height||Math.min(m.width,m.height)<min||Math.max(m.width,m.height)>16384)bad(400,`Размер: от ${min} до 16 384 пикселей по стороне; до 160 мегапикселей`);
  const portrait=[5,6,7,8].includes(m.orientation),width=portrait?m.height:m.width,height=portrait?m.width:m.height;
  const preview=join(dir,kind==='token'?'preview.webp':'preview.jpg');
  if(kind==='token'){
   await sharp(input,imageOptions).rotate().resize(512,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).webp({quality:90,alphaQuality:100}).timeout({seconds:60}).toFile(preview);
   const bytes=(await stat(preview)).size;
   return {dir,preview,bytes,width:512,height:512,metadata:{width:512,height:512,sourceWidth:width,sourceHeight:height,tiled:false,mime:'image/webp'}};
  }
  await sharp(input,imageOptions).rotate().flatten({background:'#d3ccaa'}).resize(1536,1536,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).timeout({seconds:90}).toFile(preview);
  await sharp(input,imageOptions).rotate().flatten({background:'#d3ccaa'}).jpeg({quality:85,chromaSubsampling:'4:4:4'}).tile({size:1024,overlap:0,depth:'onetile',layout:'dz',container:'fs'}).timeout({seconds:120}).toFile(join(dir,'map.dz'));
  const levels=(await readdir(join(dir,'map_files'))).filter(n=>/^\d+$/.test(n)).map(Number).sort((a,b)=>a-b),index={},pack=join(dir,'tiles.bin');
  const file=await open(pack,'w');let offset=0;
  try{for(const level of levels)for(const name of (await readdir(join(dir,'map_files',String(level)))).sort()){
   if(!/^\d+_\d+\.jpeg$|^\d+_\d+\.jpg$/.test(name))continue;
   const data=await readFile(join(dir,'map_files',String(level),name));
   index[`${level}/${name.replace(/\.jpe?g$/,'')}`]={offset,length:data.length};
   await file.write(data,0,data.length,offset);offset+=data.length;
   if(offset>100*1024*1024)bad(413,'Оптимизированная карта больше 100 МБ. Сохрани исходник с меньшим разрешением или качеством.');
  }}finally{await file.close();}
  if(!Object.keys(index).length)throw Error('Не удалось построить фрагменты карты');
  return {dir,preview,pack,bytes:offset+(await stat(preview)).size,width,height,metadata:{width,height,sourceWidth:width,sourceHeight:height,tiled:true,tileSize:1024,minLevel:levels[0],maxLevel:levels.at(-1),index,mime:'image/jpeg'}};
 }catch(e){await rm(dir,{recursive:true,force:true});if(e.status)throw e;bad(400,'Не удалось обработать изображение. Проверь формат, целостность и размер (до 160 мегапикселей).');}
}
