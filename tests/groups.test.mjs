import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase,schema} from '../db.mjs';
import {changeGroup,groupData} from '../groups.mjs';
import {snapshot,restore} from '../snapshot.mjs';

test('groups isolate masters, preserve characters, and restore both backup generations',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'aerda-groups-'));
  const db=await openDatabase({filename:join(dir,'source.sqlite')}),copy=await openDatabase({filename:join(dir,'copy.sqlite')}),legacy=await openDatabase({filename:join(dir,'legacy.sqlite')});
  try{
    await db.exec(schema);
    for(const [id,role] of [['gm-a','gm'],['gm-b','gm'],['player','player']])await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)',id,id,role,'fixture');
    await db.run('INSERT INTO characters(id,owner,state,version) VALUES(?,?,?,?)','hero','player','{"notes":["private"],"hp":7}',9);
    const a={id:'gm-a',role:'gm'},b={id:'gm-b',role:'gm'},perform=(u,action,data)=>db.transaction(()=>changeGroup(db,u,action,data));
    const first=await perform(a,'create',{name:'Север'}),second=await perform(b,'create',{name:'Север'});
    await assert.rejects(perform(b,'rename',{id:first.id,version:1,name:'Другой'}),e=>e.status===404);
    await assert.rejects(perform(b,'delete',{id:first.id,version:1}),e=>e.status===404);
    await assert.rejects(perform(b,'move',{characterId:'hero',groupId:first.id,expectedGroupId:''}),e=>e.status===404);
    await perform(a,'move',{characterId:'hero',groupId:first.id,expectedGroupId:''});
    await perform(b,'move',{characterId:'hero',groupId:second.id,expectedGroupId:''});
    assert.equal((await groupData(db,a.id)).groups.length,1);assert.equal((await groupData(db,b.id)).memberships[0].group_id,second.id);
    const before=await db.get('SELECT * FROM characters WHERE id=?','hero');
    const saved=await snapshot(db);await restore(copy,saved);
    assert.deepEqual(await groupData(copy,a.id),await groupData(db,a.id));
    await perform(a,'delete',{id:first.id,version:1});
    assert.deepEqual((await groupData(db,a.id)).memberships,[]);
    assert.equal((await groupData(db,b.id)).memberships.length,1);
    assert.deepEqual(await db.get('SELECT * FROM characters WHERE id=?','hero'),before);
    const old=structuredClone(saved);delete old.tables.character_groups;delete old.tables.character_group_members;
    await restore(legacy,old);assert.deepEqual(await groupData(legacy,a.id),{groups:[],memberships:[]});
    assert.deepEqual(await legacy.get('SELECT * FROM characters WHERE id=?','hero'),before);
    await assert.rejects(restore(legacy,old),/пустую базу/);
    await db.run('DELETE FROM characters WHERE id=?','hero');assert.equal((await groupData(db,b.id)).memberships.length,0);
  }finally{await Promise.all([db.close(),copy.close(),legacy.close()]);await rm(dir,{recursive:true,force:true});}
});
