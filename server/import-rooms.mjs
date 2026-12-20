import {DatabaseSync} from 'node:sqlite'
import {postgresPool} from './database.mjs'

if(!process.env.DATABASE_URL)throw Error('Set DATABASE_URL for the destination database.')
const source=new DatabaseSync(process.env.ROOM_DB || '.ludu/rooms.sqlite',{readOnly:true})
const pool=postgresPool(process.env.DATABASE_URL)
try{
  const client=await pool.connect()
  try{
    await client.query('BEGIN')
    const rooms=source.prepare('SELECT * FROM rooms').all()
    let imported=0
    for(const row of rooms){
      const columns=['id','host','guest','version','state','updated','started','roster']
      const values=[row.id,row.host,row.guest,row.version,row.state,row.updated,row.started ?? Number(!!row.guest),row.roster ?? null]
      const result=await client.query('INSERT INTO ludu.rooms(id,host,guest,version,state,updated,started,roster) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO NOTHING',values)
      if(result.rowCount){imported++;continue}
      const existing=(await client.query('SELECT * FROM ludu.rooms WHERE id=$1 FOR SHARE',[row.id])).rows[0]
      if(!existing || columns.some((column,i)=>String(existing[column])!==String(values[i])))throw Error('A room code has conflicting data. Import rolled back.')
    }
    await client.query('COMMIT')
    console.log('Imported '+imported+' rooms; '+(rooms.length-imported)+' already matched.')
  }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
}finally{source.close();await pool.end()}
