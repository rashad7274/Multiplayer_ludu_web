import {WebSocket} from "ws"
import {once} from "node:events"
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
  let rematch=room
  for(let i=0;i<count;i++){
    rematch=await call(path+'/action',i,{type:'rematch',version:rematch.version})
    if(i<count-1){
      assert.ok(won(rematch.match))
      assert.equal(rematch.players[i].vote,true)
    }
  }
  assert.ok(rematch.players.every(p=>!p.vote))
  assert.equal(rematch.match.teamUp,teamUp)
  assert.equal(rematch.match.ranks?.length ?? 0,0)
  assert.deepEqual(rematch.match.pieces,Array.from({length:count},()=>Array(4).fill(-1)))
})

test('lobby ownership, swaps, reactions and authoritative timeout',async t=>{
  let now=Date.now()
  const api=roomsApi(':memory:',()=>now)
  const server=createServer((req,res)=>api.handle(req,res,()=>res.end()))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{server.close();await api.close()})
  const root='http://127.0.0.1:'+server.address().port+'/api/rooms'
  const keys=Array.from({length:3},()=>randomBytes(24).toString('hex'))
  async function call(seat,path,body,status=200){
    const response=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+keys[seat]},body:body&&JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    return data
  }
  let room=await call(0,'',{},201)
  const path='/'+room.id
  async function act(seat,type,piece,status=200,extra={}){
    const result=await call(seat,path+'/action',{type,piece,version:room.version,...extra},status)
    if(status===200)room=result
  }
  await act(0,'color',2)
  room=await call(1,path+'/join',{})
  room=await call(2,path+'/join',{})
  await act(1,'kick',2,403)
  await act(0,'kick',1)
  await call(1,path,undefined,403)
  await act(2,'profile',undefined,200,{name:'Guest',avatar:5})
  assert.equal(room.players[1].avatar,5)
  await act(2,'color',2)
  assert.equal(room.players[0].color,2)
  await act(0,'color',1)
  assert.deepEqual(room.players.map(p=>p.color),[1,2])
  await act(0,'start')
  assert.equal(room.match.player,1)
  await act(0,'kick',1,403)
  const version=room.version
  now+=2000
  await act(0,'react',3)
  assert.equal(room.version,version)
  assert.equal(room.remaining,28000)
  assert.equal(room.players[0].reaction,3)
  await act(0,'react',2,429)
  now+=27999
  room=await call(0,path)
  assert.equal(room.players[1].online,false)
  assert.equal(room.players[0].reaction,undefined)
  assert.equal(room.version,version)
  now++
  const updates=await Promise.all([call(0,path),call(0,path)])
  assert.deepEqual(updates[0].match,updates[1].match)
  assert.equal(updates[0].version,version+1)
  assert.equal(updates[0].match.die,0)
  assert.equal((await call(2,path)).seat,1)
})

test('custom rooms run multiple bots, recover disconnected seats, and rematch with human votes',async t=>{
  let now=Date.now()
  const service=roomsApi(':memory:',()=>now)
  const server=createServer((req,res)=>service.handle(req,res,()=>res.end()))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{server.close();await service.close()})
  const root='http://127.0.0.1:'+server.address().port+'/api/rooms'
  const keys=[0,1].map(()=>randomBytes(24).toString('hex'))
  let path=''
  async function request(seat,body,status=200){
    const url=root+path+(body?.type?'/action':body&&path?'/join':'')
    const res=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+keys[seat]},body:body&&JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    return data
  }
  await request(0,{teamUp:true,options:{quick:true}},400)
  await request(0,{options:{blocks:'false'}},400)
  const options={quick:true,blocks:true,requireCapture:true}
  let room=await request(0,{options},201)
  path='/'+room.id
  room=await request(1,{})
  const act=(seat,type,piece,status)=>request(seat,{type,piece,version:room.version},status)
  await act(1,'addBot',1,403)
  await act(0,'addBot',3,400)
  room=await act(0,'addBot',0)
  room=await act(0,'addBot',2)
  assert.deepEqual(room.players.slice(2).map(p=>p.bot),['Easy','Hard'])
  await act(0,'addBot',1,409)
  room=await act(0,'start')
  assert.deepEqual(room.match.options,options)
  const start=room.version
  now+=30001
  room=await request(1)
  assert.equal(room.version,start+1)
  assert.equal(room.players[0].online,false)
  assert.equal((await request(0)).seat,0)
  for(let i=0;i<4000 && !won(room.match);i++){
    now+=room.players[room.match.player].bot?1601:30001
    const next=await request(0)
    assert.equal(next.version,room.version+1)
    room=next
  }
  assert.ok(won(room.match))
  room=await act(0,'rematch')
  assert.ok(won(room.match))
  room=await act(1,'rematch')
  assert.ok(!won(room.match))
  assert.deepEqual(room.match.options,options)
  assert.ok(room.match.pieces.every(row=>row[0]===0))
  assert.equal(room.match.unlocked,undefined)
})

test('accounts own their seats, record one result per game and exclude casual wins from rankings',async t=>{
  const api=roomsApi(':memory:')
  const server=createServer((req,res)=>api.handle(req,res,()=>res.end()))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{server.close();await api.close()})
  const root='http://127.0.0.1:'+server.address().port+'/api/'
  const clients=Array.from({length:3},()=>({key:randomBytes(24).toString('hex'),cookie:''}))
  async function call(i,path,body,status=200){
    const client=clients[i]
    const res=await fetch(root+path,{method:body?'POST':'GET',
      headers:{Authorization:'Bearer '+client.key,Cookie:client.cookie,'X-Ludu':'1','Content-Type':'application/json'},
      body:body&&JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    const cookie=res.headers.get('set-cookie')
    if(cookie){
      assert.match(cookie,/HttpOnly/)
      client.cookie=cookie.split(';')[0]
    }
    return data
  }
  const account={username:'player_1',password:randomBytes(4).toString('hex'),name:'Penguin',avatar:7}
  await call(0,'account/history',undefined,401)
  await call(0,'account/register',{...account,password:account.password.slice(0,7)},400)
  await call(0,'account/register',account)
  await call(1,'account/register',account,409)
  await call(1,'account/register',{...account,username:'player_2',name:'Tiger',avatar:0})
  const cookie=clients[0].cookie
  await call(0,'account/logout',{})
  clients[0].cookie=cookie
  assert.equal(await call(0,'account'),null)
  await call(0,'account/login',{...account,password:account.password+'x'},401)
  await call(0,'account/login',account)
  await call(0,'account/profile',{name:'Panda',avatar:1})
  for(const ranked of [true,false]){
    let room=await call(0,'rooms',{options:{quick:true}},201)
    const path='rooms/'+room.id
    assert.equal(room.players[0].name,'Panda')
    assert.equal(room.players[0].avatar,1)
    assert.ok(!JSON.stringify(room).includes('player_1'))
    clients[2].cookie=clients[0].cookie
    await call(2,path+'/join',{},409)
    clients[2].cookie=''
    const guest=ranked?1:2
    room=await call(guest,path+'/join',{})
    const act=async (i,type,piece)=>call(i,path+'/action',{version:room.version,type,piece})
    room=await act(0,'start')
    for(let round=0;round<2;round++){
      for(let step=0;step<3000&&!won(room.match);step++){
        const {player,pieces,die}=room.match
        const piece=pieces[player].findIndex(n=>destination(n,die)!==null)
        room=await act(player?guest:0,die?'move':'roll',piece)
      }
      assert.ok(won(room.match))
      await call(0,path)
      await call(guest,path)
      room=await act(0,'rematch')
      room=await act(guest,'rematch')
    }
  }
  const first=await call(0,'account/history')
  const second=await call(1,'account/history')
  assert.equal(first.games,4)
  assert.equal(first.ranked,2)
  assert.equal(second.games,2)
  assert.equal(first.history.length,4)
  const board=await call(2,'account/leaders?mode=Quick')
  assert.equal(board.length,2)
  assert.equal(board[0].wins+board[1].wins,2)
  assert.ok(board.every(p=>p.games===2 && !p.username && !p.id))
  assert.deepEqual(await call(2,'account/leaders?mode=Classic'),[])
})

test('live rooms authenticate seats, push changes, revoke removed seats and schedule bots', {timeout:10000}, async t=>{
  const api=roomsApi(':memory:')
  const server=createServer((req,res)=>api.handle(req,res,()=>res.end()))
  api.attach(server)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  const tokens=Array.from({length:3},()=>randomBytes(24).toString('hex'))
  const sockets=[]
  t.after(async()=>{
    for(const socket of sockets)socket.terminate()
    await api.close()
    await new Promise(resolve=>server.close(resolve))
  })
  async function post(seat,path,body){
    const res=await fetch(origin+'/api/rooms'+path,{method:'POST',headers:{Authorization:'Bearer '+tokens[seat]},body:JSON.stringify(body)})
    const data=await res.json()
    assert.ok(res.ok,JSON.stringify(data))
    return data
  }
  const room=await post(0,'',{})
  const path='/'+room.id
  function connect(seat){
    const socket=new WebSocket(origin.replace('http:','ws:')+'/api/live',{origin})
    sockets.push(socket)
    socket.once('open',()=>socket.send(JSON.stringify({id:room.id,token:tokens[seat]})))
    return socket
  }
  async function waitFor(socket,check){
    for(;;){
      const [raw]=await once(socket,'message')
      const data=JSON.parse(raw.toString())
      assert.equal(data.id,room.id)
      assert.ok(data.players.every(p=>!('key' in p)&&!('account' in p)))
      if(check(data))return data
    }
  }
  const denied=connect(2)
  const [code]=await once(denied,'close')
  assert.equal(code,1008)
  const host=connect(0)
  await waitFor(host,s=>s.seat===0)
  const joined=waitFor(host,s=>s.players.length===2)
  await post(1,path+'/join',{})
  let latest=await joined
  const guest=connect(1)
  await waitFor(guest,s=>s.seat===1)
  const removed=once(guest,'close')
  const act=(type,piece)=>post(0,path+'/action',{type,piece,version:latest.version})
  latest=await act('kick',1)
  assert.equal((await removed)[0],1008)
  latest=await act('color',1)
  latest=await act('addBot',1)
  const played=waitFor(host,s=>!!s.match.lastRolls?.[1])
  latest=await act('start')
  const after=await played
  assert.ok(after.version>latest.version)
  host.close()
  const resumed=await waitFor(connect(0),s=>s.version>=after.version)
  assert.equal(resumed.seat,0)
  assert.equal(resumed.match.lastRolls[1],after.match.lastRolls[1])
})
