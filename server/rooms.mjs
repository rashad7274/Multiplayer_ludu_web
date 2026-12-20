import { randomBytes, randomInt, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fresh, move, roll, won, names } from '../rules.ts'

const hash = token => createHash('sha256').update(token).digest('hex')
function fail(status,message){ throw Object.assign(new Error(message),{status}) }

export function roomsApi(file = process.env.ROOM_DB || '.ludu/rooms.sqlite'){
  if(file !== ':memory:') mkdirSync(dirname(file),{recursive:true})
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT, version INTEGER NOT NULL, state TEXT NOT NULL, updated INTEGER NOT NULL)')
  db.exec('BEGIN IMMEDIATE')
  try {
    if(!db.prepare('PRAGMA table_info(rooms)').all().some(column=>column.name==='started')){
      db.exec('ALTER TABLE rooms ADD COLUMN started INTEGER NOT NULL DEFAULT 0')
      db.exec('UPDATE rooms SET started=1 WHERE guest IS NOT NULL')
    }
    if(!db.prepare('PRAGMA table_info(rooms)').all().some(column=>column.name==='roster')){
      db.exec('ALTER TABLE rooms ADD COLUMN roster TEXT')
    }
    db.exec('CREATE TABLE IF NOT EXISTS presence(room TEXT, seat INTEGER, seen INTEGER, PRIMARY KEY(room,seat), FOREIGN KEY(room) REFERENCES rooms(id) ON DELETE CASCADE)')
    db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
  db.exec('PRAGMA foreign_keys=ON')
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const insert=db.prepare('INSERT INTO rooms(id,host,version,state,updated,roster) VALUES(?,?,0,?,?,?) ON CONFLICT(id) DO NOTHING')
  const read = db.prepare('SELECT * FROM rooms WHERE id=?')
  const rosterOf=row=>row.roster?JSON.parse(row.roster):[row.host,row.guest].filter(Boolean).map((key,i)=>({key,name:names[i]}))
  function member(key,name,seat){
    if(name!==undefined && (typeof name!=='string' || name.trim().length>24)) fail(400,'Use a nickname of up to 24 characters.')
    return {key,name:name?.trim() || names[seat]}
  }
  const heartbeat=db.prepare('INSERT INTO presence VALUES(?,?,?) ON CONFLICT(room,seat) DO UPDATE SET seen=excluded.seen WHERE excluded.seen-presence.seen>=4000')
  function snapshot(row,seat){
    const now=Date.now()
    heartbeat.run(row.id,seat,now)
    const online=new Set(db.prepare('SELECT seat FROM presence WHERE room=? AND seen>=?').all(row.id,now-18000).map(r=>r.seat))
    const players=rosterOf(row).map(({name},i)=>({name,online:online.has(i)}))
    return {id:row.id,seat,players,ready:players.length>=2,started:!!row.started,version:row.version,match:JSON.parse(row.state)}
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
        db.prepare('DELETE FROM rooms WHERE updated < ?').run(Date.now()-7*86400000)
        let roomId
        do{
          roomId=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
        }while(!insert.run(roomId,key,JSON.stringify(fresh()),Date.now(),JSON.stringify([member(key,body.name,0)])).changes)
        return send(201,snapshot(read.get(roomId),0))
      }
      if(!id) fail(405,'Create a room first.')
      let row=read.get(id)
      if(!row) fail(404,'This room has expired or the room code is incorrect.')
      let roster=rosterOf(row)
      let seat=roster.findIndex(player=>player.key===key)
      if(operation==='join' && req.method==='POST' && seat===-1){
        if(row.started) fail(409,'This game has already started.')
        if(roster.length>=4) fail(409,'All four seats are taken.')
        seat=roster.length
        roster.push(member(key,body.name,seat))
        const joined=db.prepare('UPDATE rooms SET roster=?, version=version+1, updated=? WHERE id=? AND started=0 AND version=?').run(JSON.stringify(roster),Date.now(),id,row.version)
        if(!joined.changes) fail(409,'The lobby changed. Please join again.')
        row=read.get(id)
      }
      if(seat===-1) fail(403,'This browser does not have a seat in this room.')
      if((!operation && req.method==='GET') || (operation==='join' && req.method==='POST')) return send(200,snapshot(row,seat))
      if(operation!=='action' || req.method!=='POST') fail(405,'Unsupported room action.')
      if(roster.length<2 || row.version!==body.version) fail(409,'The room changed. Syncing the board.')
      if(body.type==='start'){
        if(seat!==0) fail(403,'Only the host can start the game.')
        const started=db.prepare('UPDATE rooms SET started=1, state=?, version=version+1, updated=? WHERE id=? AND started=0 AND version=?').run(JSON.stringify(fresh(roster.length)),Date.now(),id,row.version)
        if(!started.changes) fail(409,'The room has already changed.')
        return send(200,snapshot(read.get(id),seat))
      }
      if(!row.started) fail(409,'Wait for the host to start the game.')
      const state=JSON.parse(row.state)
      let result
      if(body.type==='rematch' && seat===0 && won(state)) result=fresh(roster.length)
      else{
        if(state.player!==seat) fail(403,'Wait for your turn.')
        if(body.type==='roll') result=roll(state,randomInt(1,7))
        else if(body.type==='move') result=move(state,body.piece)
      }
      if(!result || result===state) fail(409,'That move is unavailable.')
      const saved=db.prepare('UPDATE rooms SET state=?,version=version+1,updated=? WHERE id=? AND version=?').run(JSON.stringify(result),Date.now(),id,row.version)
      if(!saved.changes) fail(409,'The room changed. Syncing the board.')
      send(200,snapshot(read.get(id),seat))
    }catch(error){send(error.status || 500,{error:error.status?error.message:'Room service unavailable.'})}
  }
  return {handle,close:()=>db.close()}
}
