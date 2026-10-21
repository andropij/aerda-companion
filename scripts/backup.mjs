import {DatabaseSync,backup} from 'node:sqlite';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,chmodSync} from 'node:fs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=resolve(process.env.AERDA_DATA_DIR||resolve(root,'data'),'aerda.sqlite');
if(!process.argv[2])throw Error('Укажите путь к новому файлу резервной копии.');
const destination=resolve(process.argv[2]);
if(!existsSync(source))throw Error('База не найдена. Проверьте AERDA_DATA_DIR.');
if(existsSync(destination))throw Error('Файл назначения уже существует. Выберите новое имя.');
const db=new DatabaseSync(source,{readOnly:true});
try{await backup(db,destination);chmodSync(destination,0o600);console.log('Резервная копия создана: '+destination);}finally{db.close();}
