import {randomUUID} from 'node:crypto';

const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const nameKey=name=>name.normalize('NFKC').toLocaleLowerCase('ru').replaceAll('ё','е');
const cleanName=value=>{
  if(typeof value!=='string')fail(400,'Введите название группы');
  const name=value.trim().replace(/\s+/g,' ');
  if(!name||name.length>60)fail(400,'Название группы: от 1 до 60 символов');
  return name;
};
export async function groupData(db,gmId){
  return {groups:await db.all('SELECT id,name,version FROM character_groups WHERE gm_id=? ORDER BY name_key,id',gmId),memberships:await db.all('SELECT character_id,group_id FROM character_group_members WHERE gm_id=?',gmId)};
}
// Called inside the same serialized write transaction as all other API writes.
export async function changeGroup(db,user,action,b){
  if(user.role!=='gm')fail(403,'Только для мастера');
  if(action==='move'){
    const character=await db.get('SELECT c.id,u.role FROM characters c JOIN users u ON u.id=c.owner WHERE c.id=?',b.characterId);
    if(!character)fail(404,'Персонаж не найден');
    if(character.role!=='player')fail(400,'В эти группы можно добавлять персонажей игроков');
    if(typeof b.groupId!=='string'||typeof b.expectedGroupId!=='string')fail(400,'Обновите список групп и повторите перенос');
    if(b.groupId&&!await db.get('SELECT id FROM character_groups WHERE id=? AND gm_id=?',b.groupId,user.id))fail(404,'Группа не найдена');
    const current=await db.get('SELECT group_id FROM character_group_members WHERE gm_id=? AND character_id=?',user.id,b.characterId);
    if((current?.group_id||'')!==b.expectedGroupId)fail(409,'Персонаж уже перемещён. Обновлённый список загружен.');
    if(b.groupId)await db.run('INSERT INTO character_group_members(gm_id,character_id,group_id) VALUES(?,?,?) ON CONFLICT(gm_id,character_id) DO UPDATE SET group_id=excluded.group_id',user.id,b.characterId,b.groupId);
    else await db.run('DELETE FROM character_group_members WHERE gm_id=? AND character_id=?',user.id,b.characterId);
    return {ok:true};
  }
  let group;
  if(action!=='create'){
    group=await db.get('SELECT id,name,version FROM character_groups WHERE id=? AND gm_id=?',b.id,user.id);
    if(!group)fail(404,'Группа не найдена');
    if(b.version!==group.version)fail(409,'Группа уже изменилась. Откройте её заново.');
  }
  if(action==='delete'){
    await db.run('DELETE FROM character_groups WHERE id=? AND gm_id=?',group.id,user.id);
    return {ok:true}; // Cascades only membership; characters stay intact.
  }
  if(!['create','rename'].includes(action))fail(404,'Действие не найдено');
  const name=cleanName(b.name),key=nameKey(name);
  const duplicate=await db.get('SELECT id FROM character_groups WHERE gm_id=? AND name_key=?',user.id,key);
  if(duplicate&&duplicate.id!==group?.id)fail(409,'Группа с таким названием уже есть');
  if(action==='create'){
    if(Number((await db.get('SELECT count(*) n FROM character_groups WHERE gm_id=?',user.id)).n)>=100)fail(400,'Можно создать до 100 групп');
    const id=randomUUID();await db.run('INSERT INTO character_groups(id,gm_id,name,name_key) VALUES(?,?,?,?)',id,user.id,name,key);return{id,name,version:1};
  }
  await db.run('UPDATE character_groups SET name=?,name_key=?,version=version+1 WHERE id=? AND gm_id=?',name,key,group.id,user.id);
  return{id:group.id,name,version:group.version+1};
}
