import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Match, Player } from './rules'

type Snapshot = {id:string, seat:Player, ready:boolean, version:number, match:Match}
export type Room = Snapshot & {busy:boolean, act:(type:'roll'|'move'|'rematch',piece?:number)=>void}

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
  if(!response.ok) throw Error(result.error)
  return result
}
const message=(error:unknown)=>error instanceof Error?error.message:'Could not connect to the room.'
export function CreateRoom(){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function create(){
    setBusy(true)
    try{
      const key=newKey()
      const room=await request('',key,{})
      localStorage.setItem(storageKey(room.id),key)
      location.assign('?room='+room.id)
    }catch(e){setError(message(e));setBusy(false)}
  }
  return <section className="players onlineCard"><h3>Play with a friend</h3><p>Create a private room and share the invite link.</p><button className="primary" disabled={busy} onClick={create}>{busy?'Creating…':'Create online room'}</button>{error&&<p role="alert">{error}</p>}</section>
}
export function OnlineRoom({id,children}:{id:string,children:(room:Room)=>ReactNode}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [copied,setCopied]=useState(false)
  const lock=useRef(false)
  const [key,setKey]=useState(()=>{try{return localStorage.getItem(storageKey(id)) || ''}catch{return ''}})
  const accept=useCallback((data:Snapshot)=>setSnapshot(old=>old && old.version>=data.version?old:data),[])
  useEffect(()=>{
    if(!key)return
    let live=true
    let timer=0
    async function sync(){
      try{
        const data=await request('/'+id,key)
        if(live){accept(data);setError('')}
      }catch(e){if(live)setError(message(e))}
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
  async function act(type:'roll'|'move'|'rematch',piece?:number){
    if(!snapshot || lock.current)return
    lock.current=true;setBusy(true)
    try{
      accept(await request('/'+id+'/action',key,{type,piece,version:snapshot.version}))
      setError('')
    }catch(e){setError(message(e))}finally{lock.current=false;setBusy(false)}
  }
  const invite=location.origin+location.pathname+'?room='+id
  if(snapshot?.ready)return <>{error&&<div role="status" className="networkMessage">{error} · Reconnecting…</div>}{children({...snapshot,busy,act})}</>
  return <main className="lobby"><section className="players onlineCard"><small>LUDU CLUB</small><h1>Private game</h1>
    {snapshot?<><h2>Waiting for Ocean</h2><p>You’re Coral. Send this link to your friend. The game starts when they join.</p><input aria-label="Room invite link" readOnly value={invite} onFocus={e=>e.target.select()}/>
    <button className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(invite);setCopied(true)}catch{setError('Select the invite link and copy it.')}}}>{copied?'Copied':'Copy invite link'}</button></>:
    key?<p>Reconnecting to your seat…</p>:<><p>Join as Ocean to play against your friend.</p><button className="primary" disabled={busy} onClick={join}>{busy?'Joining…':'Join room'}</button></>}
    {error&&<p role="alert">{error}</p>}<a href="./">Back to local game</a></section></main>
}
