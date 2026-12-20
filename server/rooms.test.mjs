import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {roomsApi} from './rooms.mjs'
import {destination,won,pieceOwner} from '../rules.ts'

if(process.env.TEST_DATABASE_URL)process.env.DATABASE_URL=process.env.TEST_DATABASE_URL

for(const mode of [2,3,4,'team']) test(mode+' mode can reconnect and finish a private match',async t=>{
  const teamUp=mode==='team'
  const count=teamUp?4:mode
  const directory=mkdtempSync(join(tmpdir(),'ludu-test-'))
  const file=process.env.TEST_DATABASE_URL ? undefined : join(directory,'rooms.sqlite')
  let service=roomsApi(file)
  const server=createServer((req,res)=>service.handle(req,res,()=>res.end()))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    await service.close()
    rmSync(directory,{recursive:true,force:true})
  })
  const root='http://127.0.0.1:'+server.address().port+'/api/rooms'
  const keys=Array.from({length:count+1},()=>randomBytes(24).toString('hex'))
  async function call(path,seat,body,status=200){
    const res=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+keys[seat]},body:body&&JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    return data
  }
  const host=await call('',0,{teamUp},201)
  assert.match(host.id,/^[A-HJ-NP-Z2-9]{6}$/)
  const path='/'+host.id
  await call(path+'/action',0,{type:'start',version:0},409)
  await call(path+'/action',0,{type:'roll',version:0},409)
  let room=await call(path+'/join',1,{})
  if(teamUp){
    assert.equal(room.ready,false)
    await call(path+'/action',0,{type:'start',version:room.version},409)
  }
  for(let i=2;i<count;i++) room=await call(path+'/join',i,{name:'Friend '+i})
  assert.equal(room.players.length,count)
  if(count===4)await call(path+'/join',4,{},409)
  await call(path,count,undefined,403)
  assert.equal(room.started,false)
  await call(path+'/action',1,{type:'start',version:room.version},403)
  await call(path+'/action',0,{type:'roll',version:room.version},409)
  room=await call(path+'/action',0,{type:'start',version:room.version})
  assert.equal((await call(path,1)).started,true)
  await call(path+'/join',count,{},409)
  assert.equal(room.match.pieces.length,count)
  await call(path+'/action',1,{type:'roll',version:room.version},403)
  const duplicate={type:'roll',version:room.version}
  room=await call(path+'/action',0,duplicate)
  await call(path+'/action',0,duplicate,409)
  let checkedSpectator=false
  let restored=false
  for(let step=0;step<15000 && !won(room.match);step++){
    const {player,pieces,die}=room.match
    if(room.match.ranks?.length && !checkedSpectator){
      const spectator=room.match.ranks[0]
      await service.close()
      service=roomsApi(file)
      assert.deepEqual((await call(path,spectator)).match,room.match)
      await call(path+'/action',spectator,{type:'roll',version:room.version},403)
      await call(path+'/action',0,{type:'rematch',version:room.version},player===0?409:403)
      checkedSpectator=true
    }
    if(die && !restored){
      await service.close()
      service=roomsApi(file)
      const resumed=await call(path,player)
      assert.deepEqual(resumed.match,room.match)
      await call(path+'/action',player,{type:'move',piece:7,version:room.version},409)
      restored=true
    }
    const piece=pieces[pieceOwner(room.match)].findIndex(n=>destination(n,die)!==null)
    room=await call(path+'/action',player,{type:die?'move':'roll',piece,version:room.version})
    const peer=await call(path,(player+1)%count)
    assert.deepEqual(peer.match,room.match)
  }
  assert.ok(restored && won(room.match))
  if(teamUp){
    assert.equal(room.match.teamUp,true)
    assert.ok(room.match.pieces[room.match.player^1].every(n=>n===56))
  }else{
    assert.equal(checkedSpectator,count>2)
    assert.equal(new Set(room.match.ranks).size,count)
    assert.equal(room.match.player,room.match.ranks[0])
  }
  const rematch=await call(path+'/action',0,{type:'rematch',version:room.version})
  assert.equal(rematch.match.teamUp,teamUp)
  assert.equal(rematch.match.ranks?.length ?? 0,0)
  assert.deepEqual(rematch.match.pieces,Array.from({length:count},()=>Array(4).fill(-1)))
})
