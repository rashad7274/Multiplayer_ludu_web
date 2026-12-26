import {difficulties} from './computer'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { colors, names, quadrant, teamName, won, type Match, type Options, type Player } from './rules'

import {MobileTools,useOnline} from './mobile'
import {avatars,AccountLinks} from './accounts'
const emojis=['👏','😂','😮','🔥','😎','❤️']
type Member={bot?:string,name:string,online:boolean,color:number,avatar:number,wants?:number,vote:boolean,reaction?:number}
type Snapshot = {ranked:boolean,signedIn:boolean,id:string, seat:Player, remaining:number, players:Member[], ready:boolean, started:boolean, version:number, match:Match}
export type Room = Snapshot & {busy:boolean, act:(type:'roll'|'move'|'rematch'|'react',piece?:number)=>void}

function newKey(){
  return Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('')
}
const storageKey=(id:string)=>'ludu-seat-'+id
async function request(path:string,key:string,body?:object):Promise<Snapshot>{
  const response=await fetch('/api/rooms'+path,{
    method:body?'POST':'GET', headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined, cache:'no-store',signal:AbortSignal.timeout(9000)
  })
  if(!response.headers.get('content-type')?.includes('application/json')) throw Error('The room server is unavailable.')
  const result=await response.json()
  if(!response.ok) throw Object.assign(Error(result.error),{status:response.status})
  return result
}
const message=(error:unknown)=>error instanceof Error?error.message:'Could not connect to the room.'
export function ruleLabel(options?:Options){
  return [options?.quick?'Quick · First home wins':'',options?.blocks?'Protected stacks':'',options?.requireCapture?'Capture to unlock home':''].filter(Boolean).join(' · ')
}
export function GameMenu({onRoom}:{onRoom:(id:string)=>void}){
  const {online,onOffline}=useOnline()
  const [screen,setScreen]=useState<'home'|'friends'|'join'|'computer'|'local'>('home')
  const [soloCount,setSoloCount]=useState(2)
  const [color,setColor]=useState(0)
  const [teamUp,setTeamUp]=useState(false)
  const [quick,setQuick]=useState(false)
  const [blocks,setBlocks]=useState(false)
  const [requireCapture,setCapture]=useState(false)
  const options={quick,blocks,requireCapture}
  const flags=[quick?'quick':'',blocks?'blocks':'',requireCapture?'capture':''].filter(Boolean)
  const suffix=flags.length?'?'+flags.join('&'):''
  const [nickname,setNickname]=useState('')
  const [code,setCode]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function enter(creating:boolean){
    if(busy)return
    setBusy(true);setError('')
    try{
      const id=code.trim().toUpperCase()
      const token=creating?newKey():localStorage.getItem(storageKey(id)) || sessionStorage.getItem(storageKey(id)) || newKey()
      if(!creating)sessionStorage.setItem(storageKey(id),token)
      const room=await request(creating?'':'/'+id+'/join',token,{name:nickname,teamUp:creating && teamUp,options:creating?options:undefined})
      localStorage.setItem(storageKey(room.id),token)
      onRoom(room.id)
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  if(screen==='home')return <main className="welcome">
    <div className="menuArt" aria-hidden="true">
      <div className="miniBoard">
        {['red','green','blue','yellow'].map(color=><div className={'miniYard '+color} key={color}>
          <div>{[0,1,2,3].map(i=><i key={i}/>)}</div>
        </div>)}
        <div className="miniHub"></div>
      </div>
      <div className="floatingDie">{[1,2,3,4,5].map(n=><i key={n}/>)}</div>
    </div>
    <section className="menuChoices">
      <h1>Ludu <em>Club</em></h1>
      {!online&&<p className="offlineNote" role="status">Offline · Play solo or share this device.</p>}
      <button disabled={!online} onClick={()=>setScreen('friends')}>Play with friends<small>Online · Classic, Quick or 2v2</small></button>
      <button onClick={()=>setScreen('computer')}>Play vs Computer<small>Solo · Three difficulty levels</small></button>
      <button onClick={()=>setScreen('local')}>Pass &amp; play<small>One device · 2–4 players</small></button>
      {online&&<AccountLinks onOffline={onOffline}/>}
      <MobileTools/>
    </section>
  </main>
  const titles={computer:'Play vs Computer',local:'Pass & play',friends:'Play with friends',join:'Join room'}
  return <main className="lobby"><section className="players onlineCard menuCard">
    <h1>{titles[screen]}</h1>
    {(screen==='friends'||screen==='join')&&<label>Your nickname<input maxLength={24} value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="Profile name or guest nickname" autoComplete="nickname"/></label>}
    {screen!=='join'&&<>
      <fieldset className="mode matchType"><legend>{screen==='friends'?'New room mode':'Match mode'}</legend>
        <label><input type="radio" checked={!quick&&!teamUp} onChange={()=>{setQuick(false);setTeamUp(false)}}/> Classic</label>
        <label><input type="radio" checked={quick} onChange={()=>{setQuick(true);setTeamUp(false)}}/> Quick</label>
        {screen==='friends'&&<label><input type="radio" checked={teamUp} onChange={()=>{setTeamUp(true);setQuick(false)}}/> Team Up</label>}
      </fieldset>
      {quick&&<p>Start with one guti out. First guti home wins.</p>}
      <details className="houseRules"><summary>Custom rules{blocks||requireCapture?' · On':''}</summary>
        <label><input type="checkbox" checked={blocks} onChange={e=>setBlocks(e.target.checked)}/>Protect same-color stacks</label>
        <label><input type="checkbox" checked={requireCapture} onChange={e=>setCapture(e.target.checked)}/>Capture before entering home</label>
        {requireCapture&&<p>Keep circling until {teamUp?'your team captures':'you capture'} an opponent.</p>}
      </details>
    </>}
    {screen==='local'?<>
      <p>Choose how many people are sharing this device.</p>
      {[2,3,4].map(count=><button key={count} className="restart seatChoice" onClick={()=>{location.hash=(count===2?'local':'local-'+count)+suffix}}>
        {count} players <span aria-hidden="true">{colors.slice(0,count).map(color=><i key={color} className={'playerChip '+color}/>)}</span>
      </button>)}
    </>:screen==='computer'?<>
      <div className="soloSetup">
        <fieldset><legend>Players</legend>
          {[2,4].map(n=><button key={n} aria-pressed={soloCount===n} onClick={()=>setSoloCount(n)}>
            {n} players<small>You + {n-1} CPU</small>
          </button>)}
        </fieldset>
        <fieldset><legend>Your color</legend>
          {quadrant.map(p=><button key={p} aria-pressed={color===p} onClick={()=>setColor(p)}>
            <i className={'playerChip '+colors[p]}/>{names[p]}<small>{colors[p]}</small>
          </button>)}
        </fieldset>
        <fieldset><legend>Choose difficulty to play</legend>
          {difficulties.map(level=><button key={level} onClick={()=>{location.hash='computer-'+level+'-'+soloCount+'-'+colors[color]+suffix}}>{level}</button>)}
        </fieldset>
      </div>
    </>:screen==='friends'?<>
    {teamUp&&<p>{names[0]} and {names[1]} play against {names[2]} and {names[3]}.</p>}
    <button className="primary" disabled={busy} onClick={()=>enter(true)}>{busy?'Creating…':'Create room'}</button><button className="restart" disabled={busy} onClick={()=>{setError('');setScreen('join')}}>Join room</button></>:
    <form onSubmit={e=>{e.preventDefault();void enter(false)}}><label htmlFor="code">Enter the host’s 6-character room code</label><input id="code" className="codeInput" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={6} pattern="[A-HJ-NP-Z2-9]{6}" required/><button className="primary" disabled={busy || code.length!==6}>{busy?'Joining…':'Join room'}</button></form>}
    {error&&<p role="alert">{error}</p>}
    <button className="menuBack" disabled={busy} onClick={()=>{setTeamUp(false);setError('');setScreen(screen==='join'?'friends':'home')}}>Back</button>
  </section></main>
}
export function Reactions({room}:{room:Room}){
  const [cool,setCool]=useState(false)
  useEffect(()=>{
    if(!cool)return
    const timer=setTimeout(()=>setCool(false),1300)
    return ()=>clearTimeout(timer)
  },[cool])
  return <div className="reactions" role="group" aria-label="Send a reaction">
    {emojis.map((emoji,i)=><button key={emoji} disabled={room.busy||cool} onClick={()=>{room.act('react',i);setCool(true)}}>{emoji}</button>)}
  </div>
}
export function Badge({member}:{member:Member}){
  return <span className="avatar">{avatars[member.avatar]}{member.reaction!==undefined&&<b role="status">{emojis[member.reaction]}</b>}</span>
}
function Profile({member,save,busy}:{member:Member,save:(name:string,avatar:number)=>Promise<boolean>,busy:boolean}){
  const [name,setName]=useState(member.name)
  const [avatar,setAvatar]=useState(member.avatar)
  const [editing,edit]=useState(false)
  if(!editing)return <button className="menuBack" onClick={()=>{setName(member.name);setAvatar(member.avatar);edit(true)}}>Edit nickname &amp; avatar</button>
  return <form className="profile" onSubmit={async e=>{e.preventDefault();if(await save(name,avatar))edit(false)}}>
    <label>Nickname<input maxLength={24} value={name} onChange={e=>setName(e.target.value)}/></label>
    <div className="avatarChoices">{avatars.map((icon,i)=><button type="button" key={icon} aria-pressed={avatar===i} onClick={()=>setAvatar(i)}>{icon}</button>)}</div>
    <button className="primary" disabled={busy}>Save profile</button>
  </form>
}
export function OnlineRoom({id,children}:{id:string,children:(room:Room)=>ReactNode}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [actionError,setActionError]=useState('')
  useEffect(()=>{
    if(!actionError)return
    const timer=setTimeout(()=>setActionError(''),4000)
    return ()=>clearTimeout(timer)
  },[actionError])
  const [needsLogin,setNeedsLogin]=useState(false)
  const [removed,setRemoved]=useState(false)
  const [copied,setCopied]=useState(false)
  const lock=useRef(false)
  const [key,setKey]=useState(()=>{try{return localStorage.getItem(storageKey(id)) || ''}catch{return ''}})
  const accept=useCallback((data:Snapshot)=>setSnapshot(old=>{
    if(!old || data.version>old.version)return data
    if(data.version<old.version)return old
    // Keep match identity stable across presence, clock and reaction updates.
    return {...old,players:data.players,remaining:data.remaining}
  }),[])
  useEffect(()=>{
    if(!key)return
    let live=true
    let timer=0
    async function sync(){
      try{
        const data=await request('/'+id,key)
        if(live){accept(data);setError('')}
      }catch(e){
        if(!live)return
        if(e instanceof Error && 'status' in e && e.status===401){setNeedsLogin(true);return}
        if(e instanceof Error && 'status' in e && e.status===403){
          setRemoved(true)
          sessionStorage.removeItem('ludu-active-room')
          localStorage.removeItem(storageKey(id))
          sessionStorage.removeItem(storageKey(id))
          return
        }
        setError(message(e))
      }
      if(live)timer=window.setTimeout(sync,document.hidden?2000:550)
    }
    void sync()
    return ()=>{live=false;clearTimeout(timer)}
  },[id,key,accept])
  async function join(){
    if(lock.current)return
    lock.current=true;setBusy(true)
    try{
      const token=key || sessionStorage.getItem(storageKey(id)) || newKey()
      sessionStorage.setItem(storageKey(id),token)
      const data=await request('/'+id+'/join',token,{})
      localStorage.setItem(storageKey(id),token)
      setKey(token);accept(data);setError('')
    }catch(e){setError(message(e))}finally{lock.current=false;setBusy(false)}
  }
  async function act(type:'start'|'roll'|'move'|'rematch'|'profile'|'kick'|'color'|'react'|'addBot',piece?:number,profile?:{name:string,avatar:number}){
    if(!snapshot || lock.current)return false
    lock.current=true;setBusy(true);setActionError('')
    let current=snapshot
    try{
      for(let attempt=0;;attempt++){
        try{
          accept(await request('/'+id+'/action',key,{type,piece,...profile,version:current.version}))
          return true
        }catch(e){
          // Only reapply personal edits and votes. Moves and seat removals depend on the exact board/lobby.
          if(!(e instanceof Error && 'status' in e && e.status===409) ||
              attempt>=3 || (type!=='profile' && type!=='rematch'))throw e
          current=await request('/'+id,key)
          accept(current)
          if(type==='profile' && current.started)throw e
          if(type==='rematch' && (!won(current.match) ||
              current.players[current.seat].vote!==snapshot.players[snapshot.seat].vote))return true
        }
      }
    }catch(e){setActionError(message(e));return false}
    finally{lock.current=false;setBusy(false)}
  }
  if(needsLogin)return <main className="lobby"><section className="players">
    <p>Sign in with the account that joined this room, then reopen the room code.</p>
    <a href="#profile" onClick={()=>sessionStorage.removeItem('ludu-active-room')}>Sign in</a>
    <a className="menuBack" href="./" onClick={()=>sessionStorage.removeItem('ludu-active-room')}>Main menu</a>
  </section></main>
  if(removed)return <main className="lobby"><section className="players"><h1>Seat removed</h1><p>You no longer have a seat in this lobby.</p><a href="./">Main menu</a></section></main>
  const me=snapshot?.players[snapshot.seat]
  if(snapshot?.started)return <>{actionError&&<div role="alert" className="networkMessage">{actionError}</div>}{error&&<div role="status" className="networkMessage">{error} · Reconnecting…</div>}{children({...snapshot,busy,act})}</>
  return <main className="lobby"><section className="players onlineCard"><small>LUDU CLUB</small><h1>{snapshot?.match.teamUp?'Team Up · 2v2':snapshot?.match.options?.quick?'Quick game':'Private game'}</h1>
    {snapshot?<><p>Room code</p><strong className="roomCode">{id}</strong>
    <button className="restart" onClick={async()=>{try{await navigator.clipboard.writeText(id);setCopied(true)}catch{setError('Select the room code to copy it.')}}}>{copied?'Copied':'Copy code'}</button>
    {ruleLabel(snapshot.match.options)&&<p className="ruleLabel">{ruleLabel(snapshot.match.options)}</p>}
    <p className="rankingNote">{snapshot.ranked?'Ranked · All players signed in':snapshot.signedIn?'Casual · Counts toward your history only':'Guest · No account stats for this seat'}</p>
    <h2>Players · {snapshot.players.length}/4</h2>
    {snapshot.players.map((p,i)=><div className={'row member '+colors[p.color]} key={i}>
      <Badge member={p}/><i className="playerChip"/>
      <b>{p.name}{snapshot.seat===i?' (you)':''}<small>{snapshot.match.teamUp&&teamName(p.color)+' · '}{names[p.color]}{i===0?' · Host':''} · {p.bot?'CPU · '+p.bot:p.online?'Online':'Offline'}</small></b>
      {snapshot.seat===0 && i!==0 && <button className="removeSeat" disabled={busy} onClick={()=>act('kick',i)}>Remove</button>}
    </div>)}
    {snapshot.seat===0&&snapshot.players.length<4&&<div className="soloSetup addBot"><fieldset>
      <legend>Add computer</legend>
      {difficulties.map((level,i)=><button disabled={busy} key={level} onClick={()=>act('addBot',i)}>+ {level}</button>)}
    </fieldset></div>}
    {me&&<>
      <Profile member={me} busy={busy} save={(name,avatar)=>act('profile',undefined,{name,avatar})}/>
      <div className="soloSetup"><fieldset><legend>Your color</legend>
        {quadrant.map(c=>{
          const owner=snapshot.players.find(p=>p.color===c)
          const label=c===me.color?'Yours':!owner?'Free':owner.bot?'Swap CPU':owner.wants===me.color?'Accept':me.wants===c?'Cancel':'Swap'
          return <button key={c} disabled={busy||c===me.color} aria-pressed={c===me.color} onClick={()=>act('color',c)}>
            <i className={'playerChip '+colors[c]}/>{names[c]}<small>{label}</small>
          </button>
        })}
      </fieldset></div>
      {snapshot.players.map(p=>p.wants===me.color&&<p key={p.color}>{p.name} wants to swap. Select {names[p.color]} to accept.</p>)}
      {me.wants!==undefined&&<p>Waiting for {names[me.wants]} to accept your swap.</p>}
    </>}
    <p role="status">{snapshot.match.teamUp&&!snapshot.ready?'Waiting for four players to join.':snapshot.seat===0?(snapshot.ready?snapshot.match.teamUp?'Both teams are ready.':'Start now or wait for more friends.':'Waiting for a friend to join.'):'Waiting for the host to start.'}</p>
    {snapshot.seat===0&&<button className="primary" disabled={!snapshot.ready || busy} onClick={()=>act('start')}>Start game</button>}</>:
    key?<p>Reconnecting to your seat…</p>:<><p>Join the lobby to play with your friends.</p><button className="primary" disabled={busy} onClick={join}>{busy?'Joining…':'Join room'}</button></>}
    {actionError&&<p role="alert">{actionError}</p>}{error&&<p role="alert">{error}</p>}<a href="./" onClick={()=>sessionStorage.removeItem('ludu-active-room')}>Main menu</a></section></main>
}
