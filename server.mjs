import http from 'node:http';
import {randomBytes, createHash, scryptSync, timingSafeEqual} from 'node:crypto';
import {readFileSync, writeFileSync, existsSync, statSync} from 'node:fs';
import {resolve, dirname, extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDatabase, schema} from './db.mjs';
import {groupData,changeGroup} from './groups.mjs';
import * as E from './public/engine.mjs';
import {characterLimit,createCharacter} from './public/characters.mjs';
import {createTabletop} from './tabletop.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const PORT = Number(arg('--port') || process.env.PORT || 8787);
const DATA = resolve(process.env.AERDA_DATA_DIR || resolve(ROOT, 'data'));
const onRender = process.env.RENDER === 'true';
if ((onRender || process.env.AERDA_REQUIRE_POSTGRES === '1') && !process.env.DATABASE_URL) {
  console.error('Для размещения требуется DATABASE_URL. Запуск с временной базой запрещён.');
  process.exit(1);
}
const secure = onRender || process.env.AERDA_SECURE_COOKIE === '1';
const publicURL = process.env.AERDA_PUBLIC_URL?.replace(/\/$/, '');
const random = () => randomBytes(32).toString('base64url');
const sha = s => createHash('sha256').update(s).digest('hex');
const hash = (p, s = randomBytes(16).toString('hex')) => s + ':' + scryptSync(p, s, 64, {N:16384,r:8,p:1}).toString('hex');
const dummy = hash('not-a-user-password', '01'.repeat(16));
const check = (p, h) => timingSafeEqual(Buffer.from(hash(p,h.split(':')[0]).split(':')[1],'hex'), Buffer.from(h.split(':')[1],'hex'));
const fail = (status, message) => { throw Object.assign(Error(message), {status}); };
const pwd = p => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) fail(400,'Пароль: от 10 до 200 символов'); return p; };
let db, setup = process.env.AERDA_SETUP_TOKEN;
try {
  // Schema changes use the direct connection; requests use the pooled endpoint.
  db = await openDatabase({url:process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, filename:resolve(DATA,'aerda.sqlite')});
  await db.transaction(async () => {
    await db.exec(schema);
    if (!await get('seeded',false)) {
      for (const n of JSON.parse(readFileSync(resolve(ROOT,'seed/lore.json'),'utf8'))) {
        await db.run('INSERT INTO notes(id,title,category,source,path) VALUES(?,?,?,?,?)', E.id(),n.title,n.category,n.source,n.path);
      }
      await set('seeded',true);
    }
  });
  if (process.env.DATABASE_URL_UNPOOLED && process.env.DATABASE_URL) {
    await db.close();
    db = await openDatabase({url:process.env.DATABASE_URL});
  }
  if (!await db.get('SELECT id FROM users LIMIT 1')) {
    if (!setup && (secure || db.kind === 'postgres')) throw Error('missing setup token');
    if (!setup) {
      const f = resolve(DATA,'setup-token');
      setup = existsSync(f) ? readFileSync(f,'utf8').trim() : random();
      if (!existsSync(f)) writeFileSync(f,setup,{mode:0o600});
    }
    if (secure || db.kind === 'postgres') console.log('Создайте мастера с кодом AERDA_SETUP_TOKEN из настроек сервера.');
    else console.log(`Первый запуск: http://localhost:${PORT}/#setup=${setup}`);
  }
} catch {
  console.error('Не удалось открыть базу. Проверьте DATABASE_URL и AERDA_SETUP_TOKEN. Данные и секреты не выводятся в журнал.');
  await db?.close().catch(() => {});
  process.exit(1);
}
async function get(k,d) { const r = await db.get('SELECT value FROM settings WHERE key=?',k); return r ? JSON.parse(r.value) : d; }
const tabletop=createTabletop(db);
async function set(k,v) { await db.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',k,JSON.stringify(v)); }
async function config() { return {hpMode:await get('hpMode','fixed'),formURL:await get('formURL','')}; }
const reply = (data,status = 200,headers = {}) => ({data,status,headers});
function send(res,result) {
  res.writeHead(result.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...result.headers});
  res.end(JSON.stringify(result.data));
}
async function session(req) {
  const raw = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('aerda_session='))?.slice(14);
  if (!raw || raw.length > 100) return null;
  return db.get('SELECT s.hash,s.csrf,u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE hash=? AND expires>? AND active=1',sha(raw),Date.now());
}
async function publicUser(u) {
 const alias=await db.get("SELECT key FROM settings WHERE key LIKE 'login:%' AND value=?",JSON.stringify(u.id));
 return {id:u.id,name:u.name,role:u.role,login:alias?.key.slice(6)||''};
}
async function login(u,status = 200) {
  const token = random(), csrf = random();
  await db.run('DELETE FROM sessions WHERE expires<=?',Date.now());
  await db.run('INSERT INTO sessions(hash,user_id,csrf,expires) VALUES(?,?,?,?)',sha(token),u.id,csrf,Date.now()+14*86400000);
  return reply({user:await publicUser(u),csrf},status,{'Set-Cookie':`aerda_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600${secure?'; Secure':''}`});
}
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) fail(415,'Ожидается JSON');
  let n=0,s='';
  for await (const b of req) { if ((n+=b.length)>1048576) fail(413,'Слишком большой запрос'); s+=b; }
  try { const value=JSON.parse(s||'{}'); if (!value || typeof value!=='object' || Array.isArray(value)) throw Error(); return value; }
  catch { fail(400,'Некорректный JSON'); }
}
const limits = new Map();
function rate(key,max=15) {
  const now=Date.now(); let l=limits.get(key);
  if (!l || l.end<now) { l={count:0,end:now+600000}; limits.set(key,l); }
  if (++l.count>max) fail(429,'Слишком много попыток. Подождите 10 минут.');
  if (limits.size>10000) for (const [k,v] of limits) if (v.end<now) limits.delete(k);
}
async function owned(u,id) {
  const r=u.role==='gm'?await db.get('SELECT * FROM characters WHERE id=?',id):await db.get('SELECT * FROM characters WHERE id=? AND owner=?',id,u.id);
  if (!r) fail(404,'Персонаж не найден'); return r;
}
function present(r,u) {const character=E.normalize(JSON.parse(r.state)),foreign=!!u&&r.owner!==u.id;if(foreign)character.notes=[];return {character,owner:r.owner,ownerName:r.owner_name||'',privateNotes:foreign,version:r.version,allowed:r.allowed,canUndo:!foreign&&!!r.undo&&r.undo_version===r.version};}
async function createFor(u,input) {
  const c=createCharacter(input);
  await db.run('INSERT INTO characters(id,owner,state) VALUES(?,?,?)',c.id,u.id,JSON.stringify(c));
  return present(await owned(u,c.id));
}
async function api(req,path,method,b) {
  const u=await session(req);
  if (path==='/api/session' && method==='GET') return reply({...(u?{user:await publicUser(u),csrf:u.csrf}:{}),preview:process.env.AERDA_PREVIEW==='1',setupRequired:!await db.get('SELECT id FROM users LIMIT 1')});
  if (['/api/login','/api/setup','/api/join'].includes(path) && method==='POST') {
    if (path==='/api/login') {
      const entered=E.text(b.id,40),id=/^AR-[A-F0-9]{8}$/i.test(entered)?entered.toUpperCase():await get('login:'+entered.toLowerCase(),null);
      const user=id?await db.get('SELECT * FROM users WHERE id=? AND active=1',id):null;
      const good=check(String(b.password||'').slice(0,200),user?.password||dummy);
      if (!user || !good) fail(401,'Логин / ID или пароль не совпадают');
      return login(user);
    }
    const name=E.text(b.name,60)||'Искатель', pw=hash(pwd(b.password)), id='AR-'+randomBytes(4).toString('hex').toUpperCase();
    if (path==='/api/setup') {
      if (await db.get('SELECT id FROM users LIMIT 1')) fail(403,'Мастер уже создан');
      if (typeof b.token!=='string' || sha(b.token)!==sha(setup||random())) fail(403,'Нужен код первого запуска из AERDA_SETUP_TOKEN.');
      await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)',id,name,'gm',pw);
      const user={id,name,role:'gm'};
      return login(user,201);
    }
    const invite=await db.get('SELECT * FROM invites WHERE hash=? AND used=0 AND expires>?',sha(E.text(b.code,100)),Date.now());
    if (!invite) fail(403,'Приглашение недействительно или уже использовано');
    const used=await db.run('UPDATE invites SET used=1 WHERE hash=? AND used=0',invite.hash);
    if (used.changes!==1) fail(403,'Приглашение уже использовано');
    await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)',id,name,'player',pw);
    return login({id,name,role:'player'},201);
  }
  if (!u) fail(401,'Войдите в приложение');
  if (method!=='GET' && req.headers['x-csrf-token']!==u.csrf) fail(403,'Сессия устарела. Обновите страницу.');
  if(path.startsWith('/api/tabletop/'))return reply(await tabletop.api(u,path,method,b));
  if (path==='/api/logout' && method==='POST') {
    await db.run('DELETE FROM sessions WHERE hash=?',u.hash);
    return reply({ok:true},200,{'Set-Cookie':`aerda_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure?'; Secure':''}`});
  }
  if (path==='/api/account' && method==='POST') {
    const alias=String(b.login??'').trim().toLowerCase();
    if(!/^[a-z0-9_]{3,32}$/.test(alias))fail(400,'Логин: 3–32 символа, латинские буквы, цифры и подчёркивание.');
    const existing=await get('login:'+alias,null);
    if(existing&&existing!==u.id)fail(409,'Этот логин уже занят.');
    await db.run("DELETE FROM settings WHERE key LIKE 'login:%' AND value=?",JSON.stringify(u.id));
    await set('login:'+alias,u.id);
    const name=E.text(b.name,60)||u.name;await db.run('UPDATE users SET name=? WHERE id=?',name,u.id);
    return reply({user:await publicUser({...u,name})});
  }
  if (path==='/api/characters' && method==='GET') {
    const rows=u.role==='gm'?await db.all('SELECT c.*,u.name owner_name FROM characters c JOIN users u ON u.id=c.owner'):await db.all('SELECT * FROM characters WHERE owner=?',u.id);
    return reply({characters:rows.map(r=>present(r,u)),settings:await config(),characterLimit:characterLimit(u.role)});
  }
  if (path==='/api/characters' && method==='POST') {
    if (Number((await db.get('SELECT count(*) n FROM characters WHERE owner=?',u.id)).n)>=characterLimit(u.role)) fail(409,`Все слоты заняты: лимит ${characterLimit(u.role)}. Удалите своего персонажа, чтобы освободить слот.`);
    return reply(await createFor(u,b),201);
  }
  const cm=path.match(/^\/api\/characters\/([a-f0-9-]+)(?:\/(action|delete))?$/);
  if (cm) {
    const row=await owned(u,cm[1]);
    if (method==='GET') return reply(present(row,u));
    if (method!=='POST') fail(405,'Метод не поддерживается');
    if (row.version!==b.version) fail(409,'Персонаж изменён на другом устройстве. Обновите страницу и повторите действие.');
    const foreign=row.owner!==u.id;
    if(cm[2]==='delete') {
      if(foreign)fail(403,'Удалять персонажа может только его владелец.');
      if(b.confirmDelete!==true)fail(400,'Подтвердите безвозвратное удаление персонажа.');
      const deleted=await db.run('DELETE FROM characters WHERE id=? AND owner=? AND version=?',row.id,u.id,b.version);
      if(deleted.changes!==1)fail(409,'Персонаж изменился. Обновите список и повторите удаление.');
      return reply({ok:true,id:row.id});
    }
    if(b.kind==='revive'&&u.role!=='gm')fail(403,'Воскрешать персонажей может только мастер.');
    if(foreign&&['noteAdd','noteDelete','undoLevel'].includes(b.kind))fail(403,'Личный дневник и отмена действий доступны только владельцу.');
    let c=E.normalize(JSON.parse(row.state)),result,undo=null,uv=null;
    if (b.kind==='undoLevel') {
      if (!row.undo || row.undo_version!==row.version) fail(400,'Отмена доступна сразу после повышения');
      c=JSON.parse(row.undo); E.log(c,'Повышение отменено'); result={message:'Повышение отменено'};
    } else {
      if (b.kind==='level') {
        if (u.role!=='gm' && c.level>=row.allowed) fail(403,'Мастер ещё не разрешил следующий уровень');
        undo=row.state; uv=row.version+1;
      }
      result=E.apply(c,b.kind,b.payload||{},await config());
    }
    const updated=await db.run('UPDATE characters SET state=?,version=version+1,undo=?,undo_version=? WHERE id=? AND version=?',JSON.stringify(c),undo,uv,row.id,row.version);
    if (updated.changes!==1) fail(409,'Персонаж изменён на другом устройстве. Обновите страницу.');
    return reply({...present(await owned(u,row.id),u),...result});
  }
  if (path==='/api/knowledge' && method==='GET') {
    const rows=u.role==='gm'
      ? await db.all('SELECT * FROM notes ORDER BY category,title')
      : await db.all('SELECT n.id,n.title,n.category,n.body FROM notes n WHERE (n.shared=1 OR EXISTS(SELECT 1 FROM grants g WHERE g.note_id=n.id AND g.user_id=?)) AND length(n.body)>0 ORDER BY category,title',u.id);
    if (u.role==='gm') for (const n of rows) n.grants=(await db.all('SELECT user_id FROM grants WHERE note_id=?',n.id)).map(x=>x.user_id);
    return reply({notes:rows});
  }
  if (path==='/api/feedback' && method==='POST') {
    if (!E.text(b.body)) fail(400,'Введите сообщение');
    await db.run('INSERT INTO feedback(id,user_id,kind,body,time) VALUES(?,?,?,?,?)',E.id(),u.id,E.text(b.kind,20),E.text(b.body,5000),new Date().toISOString());
    return reply({ok:true},201);
  }
  if (path.startsWith('/api/gm/')) {
    if (u.role!=='gm') fail(403,'Только для мастера');
    if (path==='/api/gm/dashboard' && method==='GET') return reply({
      ...await groupData(db,u.id),
      players:await db.all('SELECT id,name,role,active FROM users'),
      characters:(await db.all('SELECT id,owner,state,allowed FROM characters')).map(r=>{const c=JSON.parse(r.state);return{id:r.id,owner:r.owner,name:c.name,class:c.class,classLevels:c.classLevels,level:c.level,allowed:r.allowed};}),
      feedback:await db.all('SELECT f.*,u.name FROM feedback f LEFT JOIN users u ON u.id=f.user_id ORDER BY time DESC LIMIT 100'),settings:await config()
    });
    const groupAction=path.match(/^\/api\/gm\/groups\/(create|rename|delete|move)$/);
    if(groupAction&&method==='POST')return reply(await changeGroup(db,u,groupAction[1],b),groupAction[1]==='create'?201:200);
    if (path==='/api/gm/invite' && method==='POST') {
      const code=random();
      await db.run('DELETE FROM invites WHERE expires<=?',Date.now());
      await db.run('INSERT INTO invites(hash,label,expires) VALUES(?,?,?)',sha(code),E.text(b.label,100),Date.now()+7*86400000);
      return reply({code},201);
    }
    if (path==='/api/gm/level' && method==='POST') {
      const r=await db.get('SELECT state FROM characters WHERE id=?',b.id); if (!r) fail(404,'Персонаж не найден');
      await db.run('UPDATE characters SET allowed=? WHERE id=?',E.num(b.level,JSON.parse(r.state).level,20),b.id);
      return reply({ok:true});
    }
    if (path==='/api/gm/settings' && method==='POST') {
      if (!['fixed','roll','manual'].includes(b.hpMode)) fail(400,'Выберите правило здоровья');
      let url=E.text(b.formURL,1000);
      if (url) { const v=new URL(url); if (v.protocol!=='https:' || !['forms.yandex.ru','forms.yandex.com'].includes(v.hostname)) fail(400,'Нужна ссылка на forms.yandex.ru'); v.searchParams.set('iframe','1'); url=v.href; }
      await set('hpMode',b.hpMode); await set('formURL',url); return reply(await config());
    }
    if (path==='/api/gm/note' && method==='POST') {
      const id=b.id||E.id(),title=E.text(b.title,150),grants=[...new Set(b.grants||[])];
      if (!title) fail(400,'Введите название');
      for (const p of grants) if (!await db.get('SELECT id FROM users WHERE id=?',p)) fail(400,'Игрок не найден');
      await db.run('INSERT INTO notes(id,title,category,body,shared) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,category=excluded.category,body=excluded.body,shared=excluded.shared',id,title,E.text(b.category,100)||'Аэрда',E.text(b.body,50000),b.shared?1:0);
      await db.run('DELETE FROM grants WHERE note_id=?',id);
      for (const p of grants) await db.run('INSERT INTO grants VALUES(?,?)',id,p);
      return reply({id});
    }
    if (path==='/api/gm/access' && method==='POST') {
      if (b.id===u.id) fail(400,'Нельзя отключить свой доступ');
      await db.run('UPDATE users SET active=? WHERE id=?',b.active?1:0,b.id);
      if (!b.active) await db.run('DELETE FROM sessions WHERE user_id=?',b.id);
      return reply({ok:true});
    }
    if (path==='/api/gm/password' && method==='POST') {
      if (!await db.get('SELECT id FROM users WHERE id=?',b.id)) fail(404,'Игрок не найден');
      await db.run('UPDATE users SET password=? WHERE id=?',hash(pwd(b.password)),b.id);
      await db.run('DELETE FROM sessions WHERE user_id=?',b.id); return reply({ok:true});
    }
    if (path==='/api/gm/export' && method==='GET') return reply({...await groupData(db,u.id),format:'aerda-campaign-1',created:new Date().toISOString(),notes:await db.all('SELECT * FROM notes'),
      characters:(await db.all('SELECT id,owner,state,version,allowed FROM characters')).map(r=>({...r,state:{...JSON.parse(r.state),notes:r.owner===u.id?JSON.parse(r.state).notes:[]}})),
      grants:await db.all('SELECT * FROM grants'),settings:await config()});
  }
  fail(404,'Не найдено');
}
const MIME={'.webp':'image/webp','.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Robots-Tag','noindex, nofollow'); res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin'); res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self' https://forms.yandex.ru https://forms.yandex.com https://cloud.yandex.ru; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'");
  try {
    const path=new URL(req.url,'http://localhost').pathname,method=req.method;
    if (path==='/health') { send(res,reply({ok:true,storage:db.kind,version:'0.5.0-beta.2'})); return; }
    if (path.startsWith('/api/')) {
      if (!['GET','POST'].includes(method)) fail(405,'Метод не поддерживается');
      if (method!=='GET' && req.headers.origin) {
        const expected=publicURL||`${secure?'https':'http'}://${req.headers.host}`;
        if (req.headers.origin!==expected) fail(403,'Запрос с другого сайта запрещён');
      }
      const stream=path.match(/^\/api\/tabletop\/rooms\/([a-f0-9-]{36})\/events$/);
      if(stream&&method==='GET'){await tabletop.stream(req,res,session,stream[1]);return;}
      const media=path.match(/^\/api\/tabletop\/media\/([a-f0-9-]{36})\/(preview|[0-9]{1,2}\/[0-9]{1,3}_[0-9]{1,3})$/);
      if((media&&method==='GET')||(path==='/api/tabletop/library/upload'&&method==='POST')){
        const u=await session(req);if(!u)fail(401,'Войдите в приложение');
        const query=new URL(req.url,'http://localhost').searchParams;
        if(media){
          const data=await tabletop.library.read(u,media[1],query.get('room'),media[2],req.headers.range);
          if(data.contentRange)res.setHeader('Content-Range',data.contentRange);
          if(data.unsatisfiable){res.writeHead(416);res.end();return;}
          if(data.mime==='audio/mpeg')res.setHeader('Accept-Ranges','bytes');
          res.writeHead(data.contentRange?206:200,{'Content-Type':data.mime,'Cache-Control':'private, no-cache','Content-Length':data.bytes.length});
          res.end(data.bytes);return;
        }
        if(req.headers['x-csrf-token']!==u.csrf)fail(403,'Сессия устарела. Обновите страницу.');
        rate('library:'+u.id,20);req.setTimeout(180000);const result=await tabletop.library.upload(u,query.get('kind'),query.get('name'),query.get('folder')||'',req);
        tabletop.broadcast();send(res,reply(result,201));return;
      }
      const asset=path.match(/^\/api\/tabletop\/assets\/([a-f0-9-]{36})$/);
      const upload=path.match(/^\/api\/tabletop\/rooms\/([a-f0-9-]{36})\/upload$/);
      if((asset&&method==='GET')||(upload&&method==='POST')){
        const u=await session(req);if(!u)fail(401,'Войдите в приложение');
        if(asset){const bytes=await tabletop.asset(u,asset[1]);res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=60','Content-Length':bytes.length});res.end(bytes);return;}
        if(req.headers['x-csrf-token']!==u.csrf)fail(403,'Сессия устарела. Обновите страницу.');
        if(req.headers['content-type']!=='image/jpeg')fail(415,'Нужен JPEG');
        rate('map:'+u.id,30);let length=0;const chunks=[];
        for await(const chunk of req){length+=chunk.length;if(length>3*1024*1024)fail(413,'Карта больше 3 МБ');chunks.push(chunk);}
        send(res,reply(await tabletop.upload(u,upload[1],Buffer.concat(chunks)),201));return;
      }
      const b=method==='GET'?{}:await body(req);
      if (['/api/login','/api/setup','/api/join'].includes(path) && method==='POST') {
        rate(req.socket.remoteAddress,60); rate(`${req.socket.remoteAddress}:${E.text(b.id||path,60)}`);
      }
      const result=await db.transaction(()=>api(req,path,method,b),{write:method!=='GET'});
      if(method==='POST')tabletop.broadcast();
      send(res,result); return;
    }
    if (!['GET','HEAD'].includes(method)) fail(405,'Метод не поддерживается');
    const decoded=decodeURIComponent(path==='/'?'/index.html':path);
    if(['/demo.html','/demo.mjs','/review.html','/review.mjs','/tabletop-demo.html','/tabletop-demo.mjs','/dungeon-demo.mjs','/tabletop-review.html','/tabletop-review.mjs'].includes(decoded)&&process.env.AERDA_PREVIEW!=='1')fail(404,'Не найдено');
    const file=resolve(ROOT,'public','.'+decoded);
    if (!file.startsWith(resolve(ROOT,'public')+'/') || !existsSync(file) || !statSync(file).isFile()) fail(404,'Не найдено');
    res.setHeader('Content-Type',MIME[extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');
    res.end(method==='HEAD'?'':readFileSync(file));
  } catch (e) {
    const databaseError=!!e.code || /timeout|connection|socket/i.test(e.message);
    if (databaseError) console.error('Запрос к базе не выполнен; повторите после восстановления соединения.');
    if (!res.headersSent) send(res,reply({error:databaseError?'База временно недоступна. Повторите запрос.':e.message},e.status||(databaseError?503:400)));
    else res.end();
  }
});
server.requestTimeout=180000;server.headersTimeout=10000;
server.listen(PORT,process.env.HOST||'0.0.0.0',()=>console.log(`Аэрда запущена на порту ${server.address().port}; хранилище: ${db.kind}`));
process.on('SIGTERM',()=>{tabletop.close();server.close(()=>{db.close().then(()=>process.exit(0),()=>process.exit(1));});});
