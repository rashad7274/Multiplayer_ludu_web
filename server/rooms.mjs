import { randomInt, createHash } from 'node:crypto'
import { roomDatabase } from './database.mjs'
import { fresh, move, roll, won, names, destination, pieceOwner, quadrant } from '../rules.ts'

const hash = token => createHash('sha256').update(token).digest('hex')
function fail(status,message){ throw Object.assign(new Error(message),{status}) }

export function roomsApi(file,clock=Date.now){
  const db=roomDatabase(file)
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const insert=db.prepare(`INSERT INTO ${db.rooms}(id,host,version,state,updated,roster) VALUES(?,?,0,?,?,?) ON CONFLICT(id) DO NOTHING`)
  const read = db.prepare(`SELECT * FROM ${db.rooms} WHERE id=?`)
  const rosterOf=row=>(row.roster?JSON.parse(row.roster):[row.host,row.guest].filter(Boolean).map(key=>({key})))
    .map((player,i)=>({color:i,slot:i,avatar:0,...player}))
  function profile(name,avatar=0){
    if(name!==undefined && (typeof name!=='string' || name.trim().length>24)) fail(400,'Use a nickname of up to 24 characters.')
    if(!Number.isInteger(avatar)||avatar<0||avatar>=8)fail(400,'Choose an avatar.')
    return {name:name?.trim() || '',avatar}
  }
  function member(key,name,roster,avatar){
    const color=[0,1,2,3].find(c=>!roster.some(p=>p.color===c))
    const slot=[0,1,2,3].find(c=>!roster.some(p=>p.slot===c))
    return {key,color,slot,...profile(name,avatar??color)}
  }
  function newMatch(roster,teamUp){
    const match=fresh(roster.length,teamUp)
    if(!teamUp){
      match.seats=roster.map(p=>p.color)
      match.player=match.seats.indexOf(quadrant.find(c=>match.seats.includes(c)))
      match.message=names[match.seats[match.player]]+' opens the game.'
    }
    return match
  }
  const saveRoster=db.prepare(`UPDATE ${db.rooms} SET roster=?,state=?,version=version+1,updated=?,started=? WHERE id=? AND version=?`)
  const saveMove=db.prepare(`UPDATE ${db.rooms} SET state=?,version=version+1,updated=? WHERE id=? AND version=?`)
  async function timeout(row){
    if(!row.started || clock()<Number(row.updated)+30000)return row
    const state=JSON.parse(row.state)
    if(won(state))return row
    let result=state.die?state:roll(state,randomInt(1,7))
    if(result.die){
      const legal=result.pieces[pieceOwner(result)].flatMap((n,i)=>destination(n,result.die)===null?[]:[i])
      result=move(result,legal[randomInt(legal.length)])
    }
    await saveMove.run(JSON.stringify(result),clock(),row.id,row.version)
    return read.get(row.id)
  }
  const heartbeat=db.prepare(`INSERT INTO ${db.presence} VALUES(?,?,?) ON CONFLICT(room,seat) DO UPDATE SET seen=excluded.seen WHERE excluded.seen-presence.seen>=4000`)
  async function snapshot(row,seat){
    const now=clock()
    const roster=rosterOf(row)
    if(!roster[seat])fail(403,'Your seat is no longer available.')
    await heartbeat.run(row.id,roster[seat].slot,now)
    const online=new Set((await db.prepare(`SELECT seat FROM ${db.presence} WHERE room=? AND seen>=?`).all(row.id,now-18000)).map(r=>r.seat))
    const players=roster.map(({name,slot,color,avatar,vote,wants,reaction,reacted})=>({
      name:name||names[color],color,avatar,wants,vote:!!vote,online:online.has(slot),
      reaction:now-reacted<3000?reaction:undefined
    }))
    const match=JSON.parse(row.state)
    return {id:row.id,seat,players,remaining:Math.max(0,Number(row.updated)+30000-now),ready:players.length>=(match.teamUp?4:2),started:!!row.started,version:row.version,match}
  }
  async function handle(req,res,next){
    const path = req.url.split('?')[0]
    if(!path.startsWith('/api/')) return next()
    const send = (status,value)=>{
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(value))
    }
    try {
      const route = /^\/api\/rooms(?:\/([a-f0-9]{24}|[A-HJ-NP-Z2-9]{6})(?:\/(join|action))?)?$/.exec(path)
      if(!route) fail(404,'Unknown room address.')
      const [,id,operation] = route
      const token = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization || '')?.[1]
      if(!token) fail(401,'A room seat is required.')
      const key = hash(token)
      let body = {}
      if(req.method === 'POST'){
        let raw=''
        for await(const chunk of req){
          raw+=chunk
          if(raw.length>2048) fail(413,'Request is too large.')
        }
        try{body=JSON.parse(raw || '{}')}catch{fail(400,'Invalid request.')}
        if(!body || typeof body!=='object') fail(400,'Invalid request.')
      }
      if(!id && req.method==='POST'){
        await db.prepare(`DELETE FROM ${db.rooms} WHERE updated < ?`).run(clock()-7*86400000)
        let roomId
        do{
          roomId=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
        }while(!(await insert.run(roomId,key,JSON.stringify(body.teamUp===true ? fresh(4,true) : fresh()),clock(),JSON.stringify([member(key,body.name,[],body.avatar)]))).changes)
        return send(201,await snapshot(await read.get(roomId),0))
      }
      if(!id) fail(405,'Create a room first.')
      let row=await read.get(id)
      if(!row) fail(404,'This room has expired or the room code is incorrect.')
      let roster=rosterOf(row)
      let seat=roster.findIndex(player=>player.key===key)
      if(operation==='join' && req.method==='POST' && seat===-1){
        if(row.started) fail(409,'This game has already started.')
        if(roster.length>=4) fail(409,'All four seats are taken.')
        seat=roster.length
        roster.push(member(key,body.name,roster,body.avatar))
        const joined=await db.prepare(`UPDATE ${db.rooms} SET roster=?, version=version+1, updated=? WHERE id=? AND started=0 AND version=?`).run(JSON.stringify(roster),clock(),id,row.version)
        if(!joined.changes) fail(409,'The lobby changed. Please join again.')
        row=await read.get(id)
      }
      seat=rosterOf(row).findIndex(p=>p.key===key)
      if(seat===-1) fail(403,'This browser does not have a seat in this room.')
      row=await timeout(row)
      roster=rosterOf(row)
      seat=roster.findIndex(p=>p.key===key)
      if(seat<0)fail(403,'Your seat is no longer available.')
      if((!operation && req.method==='GET') || (operation==='join' && req.method==='POST')) return send(200,await snapshot(row,seat))
      if(operation!=='action' || req.method!=='POST') fail(405,'Unsupported room action.')
      const state=JSON.parse(row.state)
      const me=roster[seat]
      if(body.type==='react' && row.started && !won(state)){
        if(!Number.isInteger(body.piece)||body.piece<0||body.piece>=6)fail(400,'Unknown reaction.')
        if(clock()-me.reacted<1200)fail(429,'Please wait before reacting again.')
        me.reaction=body.piece
        me.reacted=clock()
        // Reactions don't invalidate another player's move or reset the clock.
        const saved=await db.prepare(`UPDATE ${db.rooms} SET roster=? WHERE id=? AND roster=? AND version=?`).run(JSON.stringify(roster),id,row.roster,row.version)
        if(!saved.changes)fail(409,'Try reacting again.')
        return send(200,await snapshot(await read.get(id),seat))
      }
      if(row.version!==body.version)fail(409,'The room changed. Please try again.')
      async function commit(match,started){
        const saved=await saveRoster.run(JSON.stringify(roster),JSON.stringify(match),clock(),started,id,row.version)
        if(!saved.changes)fail(409,'The room changed. Please try again.')
        const latest=await read.get(id)
        return send(200,await snapshot(latest,rosterOf(latest).findIndex(p=>p.key===key)))
      }
      if(!row.started){
        const target=body.piece
        if(body.type==='profile'){
          Object.assign(me,profile(body.name,body.avatar))
          return await commit(state,0)
        }
        if(body.type==='color'){
          if(!Number.isInteger(target)||target<0||target>3)fail(400,'Choose a valid color.')
          const other=roster.find(p=>p.color===target)
          if(other && other!==me && other.wants!==me.color){
            me.wants=me.wants===target?undefined:target
          }else{
            if(other)other.color=me.color
            me.color=target
            roster.forEach(p=>delete p.wants)
          }
          return await commit(state,0)
        }
        if(body.type==='kick'){
          if(seat!==0)fail(403,'Only the host can remove players.')
          if(!Number.isInteger(target)||target<=0||!roster[target])fail(400,'Choose a guest.')
          roster.splice(target,1)
          roster.forEach(p=>delete p.wants)
          return await commit(state,0)
        }
        if(body.type!=='start'||roster.length<2)fail(409,'Wait for the host to start the game.')
        if(state.teamUp && roster.length!==4)fail(409,'Team Up requires four players.')
        if(seat!==0)fail(403,'Only the host can start the game.')
        roster.forEach(p=>delete p.wants)
        // Team rules use fixed color indices. Credentials and presence follow the member.
        if(state.teamUp)roster.sort((a,b)=>a.color-b.color)
        return await commit(newMatch(roster,state.teamUp),1)
      }
      if(body.type==='rematch' && won(state)){
        me.vote=!me.vote
        if(!roster.every(p=>p.vote))return await commit(state,1)
        roster.forEach(p=>{delete p.vote;delete p.reaction;delete p.reacted})
        return await commit(newMatch(roster,state.teamUp),1)
      }
      let result
      if(state.player!==seat) fail(403,'Wait for your turn.')
      if(body.type==='roll') result=roll(state,randomInt(1,7))
      else if(body.type==='move') result=move(state,body.piece)
      if(!result || result===state) fail(409,'That move is unavailable.')
      const saved=await saveMove.run(JSON.stringify(result),result.die?row.updated:clock(),id,row.version)
      if(!saved.changes) fail(409,'The room changed. Syncing the board.')
      send(200,await snapshot(await read.get(id),seat))
    }catch(error){
      if(!error.status){
        const code=typeof error.code==='string' && /^[A-Z0-9_]{2,64}$/.test(error.code) ? error.code : 'UNKNOWN'
        console.error('Room service error:',code)
      }
      send(error.status || 500,{error:error.status?error.message:'Room service unavailable.'})
    }
  }
  return {handle,close:()=>db.close()}
}
