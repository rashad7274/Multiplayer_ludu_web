import {useEffect,useState,type FormEvent} from 'react'
import {colors,names,places} from './rules'

export const avatars=['🐯','🐼','🦊','🐸','🦁','🐨','🐵','🐧']
type User={id:string,username:string,name:string,avatar:number}
type Leader={name:string,avatar:number,games:number,wins:number}
type Results={games:number,wins:number,ranked:number,history:Array<{
  finished:number|string,mode:string,color:number,placement:number,participants:number,ranked:number
}>}
async function api<T>(path:string,body?:object):Promise<T>{
  const res=await fetch('/api/account'+path,{method:body?'POST':'GET',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Ludu':'1'},body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(10000)})
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'Account service unavailable.')
  return data
}
const message=(e:unknown)=>e instanceof Error?e.message:'Connection failed.'
const rate=(games:number,wins:number)=>games?Math.round(wins/games*100)+'%':'—'

export function AccountLinks({onOffline}:{onOffline:()=>void}){
  const [user,setUser]=useState<User|null>(null)
  useEffect(()=>{
    let live=true
    void api<User|null>('').then(setUser).catch(e=>{
      if(live && (e instanceof TypeError || e?.name==='TimeoutError'))onOffline()
    })
    return ()=>{live=false}
  },[onOffline])
  return <nav className="accountLinks">
    <a href="#profile">{user?avatars[user.avatar]+' '+user.name:'Profile / Sign in'}</a>
    <a href="#leaders">🏆 Leaderboard</a>
  </nav>
}

function Stats(){
  const [page,setPage]=useState(0)
  const [data,setData]=useState<Results>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let live=true
    setError('')
    void api<Results>('/history?page='+page).then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(message(e))})
    return ()=>{live=false}
  },[page])
  if(error)return <p role="alert">{error}</p>
  if(!data)return <p>Loading results…</p>
  return <>
    <div className="stats">
      {[[data.games,'Played'],[data.wins,'Wins'],[rate(data.games,data.wins),'Win rate'],[data.ranked,'Ranked']].map(([n,label])=>
        <div key={label}><strong>{n}</strong><small>{label}</small></div>)}
    </div>
    <h2>Match history</h2>
    {!data.games&&<p>Finish a game in Play with friends to see your first result.</p>}
    {data.history.map((r,i)=><div className="record" key={i}>
      <i className={'playerChip '+colors[r.color]}/>
      <div><b>{r.mode} · {names[r.color]}</b>
        <small>{new Date(Number(r.finished)).toLocaleDateString()} · {r.participants} players · {r.ranked?'Ranked':'Casual'}</small></div>
      <strong className={r.placement===1?'gold':''}>{r.placement===1?'Won':r.mode==='Classic'?places[r.placement-1]:'Lost'}</strong>
    </div>)}
    {data.games>10&&<nav className="pager">
      <button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
      {page+1} / {Math.ceil(data.games/10)}
      <button disabled={(page+1)*10>=data.games} onClick={()=>setPage(page+1)}>Next</button>
    </nav>}
  </>
}

function Leaders(){
  const [mode,setMode]=useState('')
  const [rows,setRows]=useState<Leader[]>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let live=true
    setError('');setRows(undefined)
    void api<Leader[]>('/leaders?mode='+encodeURIComponent(mode)).then(r=>{if(live)setRows(r)}).catch(e=>{if(live)setError(message(e))})
    return ()=>{live=false}
  },[mode])
  return <>
    <h1>Leaderboard</h1>
    <p>Top 50 by wins. Ties favor fewer games. Only rooms with all players signed in and no bots qualify.</p>
    <div className="filters">{['','Classic','Quick','Team Up'].map(m=>
      <button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m||'All'}</button>)}</div>
    {error?<p role="alert">{error}</p>:!rows?<p>Loading…</p>:!rows.length?<p>No ranked games yet. Play with signed-in friends to get started.</p>:
      rows.map((r,i)=><div key={i} className="record">
        <strong className={i<3?'gold':''}>#{i+1}</strong>
        <div><b>{avatars[r.avatar]} {r.name}</b><small>{r.games} played · {rate(r.games,r.wins)} win rate</small></div>
        <strong>{r.wins} {r.wins===1?'win':'wins'}</strong>
      </div>)}
    <a href="#profile">My profile</a>
  </>
}

function ProfilePage(){
  const [user,setUser]=useState<User|null>()
  const [register,setRegister]=useState(false)
  const [editing,setEditing]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [avatar,setAvatar]=useState(0)
  useEffect(()=>{void api<User|null>('').then(setUser).catch(e=>{setUser(null);setError(message(e))})},[])
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy)return
    const fields=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true);setError('')
    try{
      const action=user?(editing?'profile':'logout'):(register?'register':'login')
      const next=await api<User|null>('/'+action,{...fields,avatar})
      setUser(next);setEditing(false);setRegister(false)
      if(!next)sessionStorage.removeItem('ludu-active-room')
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  if(user===undefined)return <p>Loading profile…</p>
  return <>
    {user&&!editing?<><div className="identity"><span>{avatars[user.avatar]}</span><div><h1>{user.name}</h1>
      <small>@{user.username}</small></div></div>
      <form className="pager" onSubmit={submit}>
        <button type="button" onClick={()=>{setAvatar(user.avatar);setEditing(true);setError('')}}>Edit profile</button>
        <button disabled={busy}>Sign out</button>
      </form>
      <Stats/>
      <a href="#leaders">View leaderboard</a></>:<>
      <h1>{user?'Edit profile':register?'Create account':'Sign in'}</h1>
      <form onSubmit={submit} key={user?'edit':register?'new':'login'}>
        {!user&&<>
          <label>Username<input name="username" required pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" placeholder="Letters, numbers or underscores"/></label>
          <label>Password<input name="password" type="password" required minLength={15} maxLength={128} autoComplete={register?'new-password':'current-password'} placeholder="15 or more characters"/></label>
        </>}
        {(register||user)&&<>
          <label>Public display name<input name="name" defaultValue={user?.name} autoComplete="nickname" required maxLength={24}/></label>
          <p>Use a nickname. Your display name and avatar appear on the leaderboard.</p>
          <div className="avatarChoices">{avatars.map((icon,i)=><button type="button" key={icon} aria-pressed={avatar===i} onClick={()=>setAvatar(i)}>{icon}</button>)}</div>
        </>}
        {register&&<p>Save your password. Account recovery isn’t available yet.</p>}
        <button className="primary" disabled={busy}>{busy?'Please wait…':user?'Save profile':register?'Create account':'Sign in'}</button>
      </form>
      <button className="menuBack" disabled={busy} onClick={()=>{setError('');if(user)setEditing(false);else setRegister(!register)}}>
        {user?'Cancel':register?'Already registered? Sign in':'Create an account'}</button>
    </>}
    {error&&<p role="alert">{error}</p>}
    {!editing&&!register&&<DeviceGames/>}
  </>
}
export function AccountPage({leaders}:{leaders:boolean}){
  return <main className="lobby accountPage"><section className="players">
    <a className="accountBack" href="./">‹ Main menu</a>
    {leaders?<Leaders/>:<ProfilePage/>}
  </section></main>
}

type DeviceGame={finished:number,mode:string,winner:number,count:number,opponent:string}
const deviceKey='ludu-device-history-v1'
function deviceGames():DeviceGame[]{
  try{
    const rows=JSON.parse(localStorage.getItem(deviceKey)||'[]')
    return Array.isArray(rows)?rows:[]
  }catch{return []}
}
export function recordDeviceGame(game:DeviceGame){
  try{localStorage.setItem(deviceKey,JSON.stringify([game,...deviceGames()].slice(0,50)))}catch{}
}
function DeviceGames(){
  const games=deviceGames()
  return <details className="deviceGames">
    <summary>Games on this device ({games.length})</summary>
    <p>Last 50 solo and pass-and-play games in this browser. These games stay separate from online stats.</p>
    {games.map((g,i)=><div className="record" key={i}>
      <i className={'playerChip '+colors[g.winner]}/>
      <div><b>{names[g.winner]} won · {g.mode}</b>
        <small>{new Date(g.finished).toLocaleDateString()} · {g.count} players · {g.opponent}</small></div>
    </div>)}
  </details>
}
