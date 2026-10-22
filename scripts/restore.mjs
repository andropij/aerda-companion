import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDatabase} from '../db.mjs';
import {restore,tables} from '../snapshot.mjs';

// Never overwrite a populated target. SQLite source is read-only and unmodified.
if(!process.argv[2])throw Error('Укажите файл полной копии JSON или SQLite.');
const file=resolve(process.argv[2]),bytes=readFileSync(file);
let data;
if(bytes.subarray(0,16).toString()==='SQLite format 3\u0000'){
  const {DatabaseSync}=await import('node:sqlite');
  const source=new DatabaseSync(file,{readOnly:true});
  try{
    source.exec('BEGIN');
    data={format:'aerda-database-1',tables:{}};
    for(const [table,columns] of Object.entries(tables))data.tables[table]=source.prepare(`SELECT ${columns.join(',')} FROM ${table}`).all();
  }finally{source.close();}
}else data=JSON.parse(bytes.toString());
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const db=await openDatabase({url:process.env.DATABASE_URL_UNPOOLED||process.env.DATABASE_URL,
  filename:resolve(process.env.AERDA_DATA_DIR||resolve(root,'data'),'aerda.sqlite')});
try{await restore(db,data);console.log('Полная копия восстановлена. ID, пароли и данные сохранены.');}
catch{console.error('Восстановление отменено: проверьте подключение, формат копии и пустоту целевой базы. Существующие данные не перезаписаны.');process.exitCode=1;}
finally{await db.close();}
