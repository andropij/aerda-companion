export const PORTRAIT_MAX_BYTES = 10 * 1024 * 1024;
export const PORTRAIT_MAX_DATA = 240000;
export const PORTRAIT_HELP = 'PNG, JPEG или WebP до 10 МБ. Минимум 64 × 64 пикселя, рекомендуем от 512 × 512. Изображение автоматически уменьшается до 512 пикселей по длинной стороне.';
export function checkPortraitFile(file) {
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('Портрет: выберите PNG, JPEG или WebP.');
  if(file.size>PORTRAIT_MAX_BYTES) throw Error('Портрет: файл больше 10 МБ. Выберите изображение поменьше.');
  if(!file.size) throw Error('Портрет: файл пуст.');
}
export function portraitSize(width,height) {
  if(width<64 || height<64) throw Error(`Портрет слишком маленький: ${width} × ${height}. Минимум — 64 × 64 пикселя.`);
  if(width*height>40000000) throw Error('Портрет: больше 40 миллионов пикселей. Уменьшите разрешение изображения.');
  const scale=Math.min(1,512/Math.max(width,height));
  return [Math.round(width*scale),Math.round(height*scale)];
}
export async function preparePortrait(file) {
  checkPortraitFile(file);
  const url=URL.createObjectURL(file), img=new Image();
  try {
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Портрет: файл повреждён или не является поддерживаемым изображением.'));img.src=url;});
    const [width,height]=portraitSize(img.naturalWidth,img.naturalHeight),canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    if(!ctx) throw Error('Не удалось обработать портрет в этом браузере.');
    ctx.fillStyle='#f4efe4';ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height);
    for(const quality of [.85,.7,.5,.3]) {const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=PORTRAIT_MAX_DATA)return data;}
    throw Error('Не удалось сжать портрет. Выберите другое изображение.');
  } finally {URL.revokeObjectURL(url);}
}
