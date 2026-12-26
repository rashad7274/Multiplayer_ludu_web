import {randomBytes, randomUUID, createHash, scrypt, timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {won,teamName} from '../rules.ts'

const derive=promisify(scrypt)
const digest=value=>createHash('sha256').update(value).digest('hex')
const lifetime=14*86400
function fail(status,message){throw Object.assign(Error(message),{status})}
function profile(body){
  const name=body.name?.trim?.()
  if(!name || name.length>24 || !Number.isInteger(body.avatar) || body.avatar<0 || body.avatar>7)
    fail(400,'Choose an avatar and a display name of 1–24 characters.')
  return [name,body.avatar]
}

export function accounts(db,clock){
  const players=db.prefix+'players',sessions=db.prefix+'sessions',results=db.prefix+'results'
  const attempts=new Map()
  let pending=0
  function cookie(req){
    return /(?:^|;\s*)ludu_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]
  }
  function setCookie(req,res,token){
    const secure=req.socket.encrypted || process.env.RENDER || req.headers['x-forwarded-proto']==='https'
    res.setHeader('Set-Cookie',`ludu_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token?lifetime:0}${secure?'; Secure':''}`)
  }
  async function current(req){
    const token=cookie(req)
    if(!token)return null
    return await db.prepare(`SELECT p.id,p.username,p.nickname AS name,p.avatar FROM ${players} p
      JOIN ${sessions} s ON s.player=p.id WHERE s.digest=? AND s.expires>?`).get(digest(token),clock()) || null
  }
  async function handle(req,res,path,body,send){
    const action=path.slice('/api/account'.length)
    if(req.method==='GET'){
      if(action==='/leaders'){
        const modes=['Classic','Quick','Team Up']
        const mode=new URL(req.url,'http://local').searchParams.get('mode')
        if(mode&&!modes.includes(mode))fail(400,'Invalid mode.')
        const leaders=await db.prepare(`SELECT p.nickname AS name,p.avatar,COUNT(*) AS games,
          SUM(CASE WHEN r.placement=1 THEN 1 ELSE 0 END) AS wins FROM ${players} p
          JOIN ${results} r ON p.id=r.player WHERE ranked=1 ${mode?'AND mode=?':''}
          GROUP BY p.id,p.nickname,p.avatar ORDER BY wins DESC,games ASC,p.id LIMIT 50`).all(...(mode?[mode]:[]))
        return send(200,leaders.map(p=>({...p,wins:Number(p.wins),games:Number(p.games)})))
      }
      const user=await current(req)
      if(action==='')return send(200,user)
      if(!user)fail(401,'Sign in to see match history.')
      if(action==='/history'){
        const page=Number(new URL(req.url,'http://local').searchParams.get('page')||0)
        if(!Number.isSafeInteger(page)||page<0||page>1000000)fail(400,'Invalid page.')
        const totals=await db.prepare(`SELECT COUNT(*) AS games,
          SUM(CASE WHEN placement=1 THEN 1 ELSE 0 END) AS wins, SUM(ranked) AS ranked
          FROM ${results} WHERE player=?`).get(user.id)
        const history=await db.prepare(`SELECT finished,mode,color,placement,participants,ranked
          FROM ${results} WHERE player=? ORDER BY finished DESC,game LIMIT 10 OFFSET ?`).all(user.id,page*10)
        return send(200,{games:Number(totals.games),wins:Number(totals.wins),ranked:Number(totals.ranked),history})
      }
      fail(404,'Unknown account page.')
    }
    if(req.method!=='POST'||req.headers['x-ludu']!=='1'||req.headers['sec-fetch-site']==='cross-site')fail(403,'Use the game to manage your profile.')
    const old=cookie(req)
    if(action==='/logout'){
      if(old)await db.prepare(`DELETE FROM ${sessions} WHERE digest=?`).run(digest(old))
      setCookie(req,res,'')
      return send(200,null)
    }
    if(action==='/profile'){
      const user=await current(req)
      if(!user)fail(401,'Please sign in again.')
      await db.prepare(`UPDATE ${players} SET nickname=?,avatar=? WHERE id=?`).run(...profile(body),user.id)
      return send(200,await current(req))
    }
    if(action!=='/register'&&action!=='/login')fail(404,'Unknown account action.')
    const username=typeof body.username==='string'?body.username.trim().toLowerCase():''
    if(!/^[a-z0-9_]{3,24}$/.test(username))fail(400,'Use 3–24 letters, numbers or underscores.')
    if(typeof body.password!=='string'||body.password.length<15||body.password.length>128)fail(400,'Use a password of 15–128 characters.')
    const address=req.socket.remoteAddress
    for(const [key,entry] of attempts)if(entry.until<=clock())attempts.delete(key)
    for(const [key,max] of [['ip:'+address,40],['user:'+username,8]]){
      const entry=attempts.get(key)??{until:clock()+60000,count:0}
      attempts.set(key,entry)
      if(++entry.count>max||pending>=3)fail(429,'Too many attempts. Try again in a minute.')
    }
    pending++
    try{
      const existing=await db.prepare(`SELECT * FROM ${players} WHERE username=?`).get(username)
      const [salt,expected]=existing?.password_hash.split(':')??[randomBytes(16).toString('hex')]
      const hash=await derive(body.password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
      let id=existing?.id
      if(action==='/register'){
        id=randomUUID()
        const created=await db.prepare(`INSERT INTO ${players}(id,username,password_hash,nickname,avatar)
          VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING`).run(id,username,salt+':'+hash.toString('hex'),...profile(body))
        if(!created.changes)fail(409,'That username is taken.')
      }else if(!existing||!timingSafeEqual(hash,Buffer.from(expected,'hex')))fail(401,'Incorrect username or password.')
      const token=randomBytes(32).toString('hex')
      await db.prepare(`DELETE FROM ${sessions} WHERE expires<=? OR digest=?`).run(clock(),digest(old||''))
      await db.prepare(`INSERT INTO ${sessions}(digest,player,expires) VALUES(?,?,?)`).run(digest(token),id,clock()+lifetime*1000)
      setCookie(req,res,token)
      return send(200,await db.prepare(`SELECT id,username,nickname AS name,avatar FROM ${players} WHERE id=?`).get(id))
    }finally{pending--}
  }
  function save(row,roster,state,sql){
    const now=clock()
    const args=[JSON.stringify(state),state.die?row.updated:now,row.id,row.version]
    if(!won(state)||!roster.some(p=>p.account))return db.prepare(sql).run(...args)
    const mode=state.teamUp?'Team Up':state.options?.quick?'Quick':'Classic'
    const ranked=Number(roster.every(p=>p.account))
    const game=randomUUID()
    const records=roster.flatMap(({account,color},i)=>{
      if(!account)return []
      const place=state.teamUp?(teamName(i)===teamName(state.player)?1:2):state.ranks.indexOf(i)+1
      return [[game,account,now,mode,color,place,roster.length,ranked]]
    })
    return db.finish(sql,args,`INSERT INTO ${results}(game,player,finished,mode,color,placement,participants,ranked)
      VALUES(?,?,?,?,?,?,?,?)`,records)
  }
  return {current,handle,save}
}
