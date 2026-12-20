import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import pg from 'pg'

export function postgresPool(connectionString){
  const url=new URL(connectionString)
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  // Configure TLS here so URL flags cannot override certificate verification.
  for(const key of ['ssl','sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(key)
  const pool=new pg.Pool({
    connectionString:url.toString(), max:5, connectionTimeoutMillis:8000,
    ssl:local?false:{rejectUnauthorized:true}
  })
  pool.on('error',()=>console.error('An idle PostgreSQL connection closed.'))
  return pool
}

export function roomDatabase(file){
  if(!file && process.env.DATABASE_URL){
    const pool=postgresPool(process.env.DATABASE_URL)
    return {
      rooms:'ludu.rooms',presence:'ludu.presence',close:()=>pool.end(),
      prepare(sql){
        let n=0
        const text=sql.replace(/\?/g,()=>'$'+(++n))
        const query=args=>pool.query(text,args)
        return {
          get:async(...args)=>(await query(args)).rows[0],
          all:async(...args)=>(await query(args)).rows,
          run:async(...args)=>({changes:(await query(args)).rowCount})
        }
      }
    }
  }
  file ??= process.env.ROOM_DB || '.ludu/rooms.sqlite'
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
  return {rooms:'rooms',presence:'presence',prepare:sql=>db.prepare(sql),close:()=>db.close()}
}
