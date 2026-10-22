import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,chmodSync,writeFileSync} from 'node:fs';
import {openDatabase} from '../db.mjs';
import {snapshot} from '../snapshot.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=resolve(process.env.AERDA_DATA_DIR||resolve(root,'data'),'aerda.sqlite');
if(!process.argv[2])throw Error('Укажите путь к новому файлу резервной копии.');
const destination=resolve(process.argv[2]);
if(existsSync(destination))throw Error('Файл назначения уже существует. Выберите новое имя.');
const url=process.env.DATABASE_URL_UNPOOLED||process.env.DATABASE_URL;
if(url){
  const db=await openDatabase({url});
  try{writeFileSync(destination,JSON.stringify(await snapshot(db)),{flag:'wx',mode:0o600});}
  catch{console.error('Не удалось создать копию PostgreSQL. Проверьте подключение и путь.');process.exitCode=1;}
  finally{await db.close();}
}else{
  if(!existsSync(source))throw Error('База не найдена. Проверьте AERDA_DATA_DIR.');
  const {DatabaseSync,backup}=await import('node:sqlite');
  const db=new DatabaseSync(source,{readOnly:true});
  try{await backup(db,destination);chmodSync(destination,0o600);}finally{db.close();}
}
if(!process.exitCode)console.log('Резервная копия создана: '+destination);
