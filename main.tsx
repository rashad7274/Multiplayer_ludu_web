/// <reference types="vite/client" />
import {computerChoice, difficulties, type Difficulty} from './computer'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {createRoot} from 'react-dom/client'
import {colors, displayMessage, target, stepTo, onTrack, homeLocked, type Options, fresh, move, names, places, pieceOwner, teams, teamName, standings, quadrant, roll, safe, square, won, type Player, type Match} from './rules'
import {ruleLabel, Badge, Reactions, GameMenu, OnlineRoom, type Room} from './online'
import {AccountPage,recordDeviceGame} from './accounts'
import './style.css'
import {Fullscreen,pulse,cancelHaptics} from './mobile'
import {enabled,play,silence,toggleSound} from './sound'

function SoundButton(){
  const [on,setOn]=useState(enabled)
  return <button type="button" className="rulesButton soundButton" aria-pressed={on} aria-label="Sound effects" title={on?'Mute sounds':'Enable sounds'} onClick={()=>setOn(toggleSound())}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9h4l5-5v16l-5-5H3z"/>
      <path d={on?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6l-6 6'}/>
    </svg>
  </button>
}

type Point = [number, number]
const quarter: Point[] = [[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]]
function rotate([x,y]:Point): Point {return [14-y,x]}
const track: Point[] = []
let arc = quarter
for(let side=0;side<4;side++){track.push(...arc); arc=arc.map(rotate)}

// Rotate the four red triangle slots into each player's home, keeping pawns upright.
const homeSlots:Point[]=[[5.84,7],[5.84,6.32],[5.84,7.68],[6.42,7]]
const homeScale=.49
function boardPoint(position:number, player:number, piece:number): Point {
  if(onTrack(position)) return track[square(position,player)]
  let point:Point=position===56?homeSlots[piece]:[position-50,7]
  for(let i=0;i<quadrant[player];i++)point=rotate(point)
  return position===56?[point[0],point[1]+.08]:point
}
type Travel = {player:Player, piece:number, frames:Keyframe[], duration:number, pause:number, result:Match}
function load(saveKey:string,count:number,options:Options): Match {
  try {
    const s=JSON.parse(localStorage.getItem(saveKey) || 'null')
    if(s && Number.isInteger(s.player) && s.player>=0 && s.player<count && Number.isInteger(s.die) && s.die>=0 && s.die<=6 && typeof s.message==='string' && Array.isArray(s.pieces) && s.pieces.length===count && s.pieces.every((row:unknown)=>Array.isArray(row) && row.length===4 && row.every(p=>Number.isInteger(p)&&p>=-1&&p<=57))) return s
  } catch {}
  return fresh(count,false,options)
}
const pipPositions = [[], [4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8], [0,2,3,5,6,8]]
function Die({value}: {value:number}){
  return <span className="die" aria-hidden="true">{Array.from({length:9},(_,i)=><i className={pipPositions[value].includes(i)?'pip':''} key={i}/>)}</span>
}
function Cube({face}:{face:number}){
  const side=[1,2,3].filter(n=>n!==face && n!==7-face)
  return <span className="cube" aria-hidden="true">
    {[face,side[0],side[1],7-side[0],7-side[1],7-face].map(n=><Die key={n} value={n}/>)}
  </span>
}

function Confetti(){
  return <div className="confetti" aria-hidden="true">{Array.from({length:64},(_,i)=>
    <i key={i} style={{left:(i*37%100)+'%',animationDelay:(i*71%850)+'ms',
      animationDuration:1800+i*113%1400+'ms',background:['#ffd34b','#ff5373','#62e99f','#52caff','#fff'][i%5]}}/>
  )}</div>
}

function Countdown({remaining,version}:{remaining:number,version:number}){
  const [seconds,setSeconds]=useState(Math.ceil(remaining/1000))
  useEffect(()=>{
    const end=performance.now()+remaining
    let timer=0
    function tick(){
      const left=Math.max(0,end-performance.now())
      setSeconds(Math.ceil(left/1000))
      if(left>0)timer=window.setTimeout(tick,(left%1000||1000)+5)
    }
    tick()
    return ()=>clearTimeout(timer)
  },[remaining,version])
  return <time className={seconds<=5?'urgent':''}>{seconds}s </time>
}
function Game({room,level,count=2,color=0,options={},suffix=''}:{options?:Options,suffix?:string,room?:Room,level?:Difficulty,count?:number,color?:number}){
  // Both opposite pairs share the same relative track and safe-square pattern.
  const offset=level && count===2 && color>=2?2:0
  const seat=(p:number)=>room?.players[p]?.color ?? p+offset
  const playerAt=(c:number)=>room?room.players.findIndex(p=>p.color===c):c-offset
  const human=(color-offset) as Player
  // Only rotate the view. Saved positions and turn order use the original seats.
  const turns=room?2-quadrant[seat(room.seat)]:level?2-quadrant[color]:0
  const cornerSeat=(corner:number)=>quadrant.indexOf((corner+4-turns)%4)
  const viewSeat=(p:number)=>quadrant.indexOf((quadrant[seat(p)]+turns)%4)
  const palette=[0,1,2,3].map(corner=>colors[cornerSeat(corner)])
  const setup=count===2 && color===0?'':'-'+count+'-'+colors[color]
  const saveKey=(level?'ludu-computer-v1-'+level+setup:'ludu-club-match-v1'+(count===2?'':'-'+count))+suffix
  const [s,set]=useState(()=>room?.match ?? load(saveKey,count,options))
  useEffect(()=>()=>{silence();cancelHaptics()},[])
  const owner=pieceOwner(s)
  const [panel,show]=useState<'rules'|'restart'|null>(null)
  useEffect(()=>{if(room)return;try{localStorage.setItem(saveKey,JSON.stringify(s))}catch{}},[s,room,saveKey])
  const [rolling,setRolling]=useState<number|null>(null)
  const [onlineRoll,setOnlineRoll]=useState<Player|null>(null)
  const boardRef=useRef<HTMLDivElement>(null)
  const tokenRef=useRef<HTMLSpanElement>(null)
  const celebrate=useRef(!won(s))
  const [travel,setTravel]=useState<Travel|null>(null)
  useLayoutEffect(()=>{
    if(!travel || !tokenRef.current) return
    const effects:Animation[]=[]
    const board=boardRef.current!
    const delay=travel.duration
    if(travel.pause){
      if(travel.result.pieces[travel.player][travel.piece]===56){
        const hub=board.querySelector('.hub')!
        effects.push(hub.animate([{filter:'brightness(1)'},{filter:'brightness(2)'},{filter:'brightness(1)'}],{delay,duration:travel.pause}))
      }
      s.pieces.forEach((row,p)=>row.forEach((n,i)=>{
        if(n<0 || travel.result.pieces[p][i]!==-1)return
        const pawn=board.querySelector('[data-token="'+p+'-'+i+'"]')
        const socket=board.querySelector('[data-yard="'+p+'-'+i+'"]')
        if(!pawn || !socket)return
        const a=pawn.getBoundingClientRect(), b=socket.getBoundingClientRect()
        const x=b.x-a.x+(b.width-a.width)/2, y=b.y-a.y+(b.height-a.height)/2
        effects.push(pawn.animate([
          {transform:'none'},
          {transform:`translate(${x/2}px,${y/2-board.clientHeight*.09}px) rotate(180deg) scale(1.3)`},
          {transform:`translate(${x}px,${y}px) rotate(360deg) scale(${b.width/a.width})`}
        ],{delay,duration:travel.pause,fill:'forwards',easing:'ease-in-out'}))
      }))
    }
    const animation=tokenRef.current.animate(travel.frames,{
      duration:travel.duration, endDelay:travel.pause, fill:'both', easing:'linear'
    })
    animation.onfinish=()=>{
      set(travel.result)
      setTravel(null)
    }
    return ()=>{
      animation.onfinish=null
      animation.cancel()
      effects.forEach(effect=>effect.cancel())
    }
  },[travel])

  function startMove(piece:number, button:HTMLButtonElement){
    if(travel)return
    if(room){room.act('move',piece);return}
    const result=move(s,piece)
    if(result!==s) animateMove(piece,button,result)
  }
  function soundMove(piece:number,result:Match,duration:number){
    const from=s.pieces[owner][piece], to=result.pieces[owner][piece]
    const steps=duration&&from!==-1?s.die||result.lastRolls?.[s.player]||1:1
    for(let i=1;i<=steps;i++)void play('step',duration*i/steps)
    const capture=s.pieces.some((row,p)=>row.some((n,i)=>n>=0 && result.pieces[p][i]===-1))
    pulse(won(result)?[45,45,75,45,110]:to===56?[25,40,60]:capture?[35,30,35]:12,duration)
    if(won(result))void play('win',duration+(duration?520:0))
    else if(to===56)void play('home',duration)
    else if(capture){
      void play('capture',duration)
      void play('bonus',duration+200)
    }else if(result.player===s.player)void play('bonus',duration)
  }
  function animateMove(piece:number,button:HTMLButtonElement,result:Match){
    const board=boardRef.current
    if(!board || !button.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      soundMove(piece,result,0)
      set(result)
      return
    }
    const bounds=board.getBoundingClientRect()
    const origin=button.getBoundingClientRect()
    let x=(origin.left+origin.width/2-bounds.left-board.clientLeft)*100/board.clientWidth
    let y=(origin.top+origin.height/2-bounds.top-board.clientTop)*100/board.clientHeight
    const frame=(left:number,top:number,scale:number):Keyframe=>({
      left:left+'%',top:top+'%',transform:'translate(-50%, -50%) scale('+scale+')'
    })
    const frames=[frame(x,y,1)]
    const from=s.pieces[owner][piece]
    const to=result.pieces[owner][piece]
    const steps=from===-1?1:s.die||result.lastRolls?.[s.player]||1
    for(let hop=1;hop<=steps;hop++){
      const position=hop===steps?to:stepTo(s,from,hop)!
      const [column,row]=boardPoint(position,viewSeat(owner),piece)
      const endX=(column+0.5)*100/15
      const endY=(row+0.5)*100/15
      frames.push(frame((x+endX)/2,(y+endY)/2-0.8,1.09),frame(endX,endY,position===56?homeScale:1))
      x=endX
      y=endY
    }
    const capture=s.pieces.some((row,p)=>row.some((n,i)=>n>=0 && result.pieces[p][i]===-1))
    const pause=to===56?520:capture?420:0
    const duration=from===-1?300:steps*155
    soundMove(piece,result,duration)
    setTravel({player:owner,piece,frames,pause,duration,result})
  }
  // A forced move is saved with its roll. Replay both stages from that one result.
  useLayoutEffect(()=>{
    if(travel)return
    const result=room?.match ?? (rolling===null ? s : roll(s,rolling))
    if(result===s)return
    const face=result.lastRolls?.[s.player]
    const rolled=rolling!==null || (face && !s.die && JSON.stringify(roll(s,face))===JSON.stringify(result))
    const piece=s.pieces[owner].findIndex((n,i)=>result.pieces[owner][i]!==n)
    const button=boardRef.current?.querySelector<HTMLButtonElement>('[data-token="'+owner+'-'+piece+'"]')
    function land(){
      if(button && (rolled || (s.die && JSON.stringify(move(s,piece))===JSON.stringify(result)))){
        animateMove(piece,button,result)
      }else set(result)
    }
    if(rolled){pulse([15,40,15]);void play('roll')}
    if(!rolled || window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      setRolling(null)
      land()
      return
    }
    if(room)setOnlineRoll(s.player)
    const timer=window.setTimeout(()=>{
      setRolling(null)
      setOnlineRoll(null)
      land()
    },480)
    return ()=>{window.clearTimeout(timer);setOnlineRoll(null)}
  },[room?.match,s,travel,rolling])
  const finished=won(s)
  useEffect(()=>{if(!finished)celebrate.current=true},[finished])
  const previouslyFinished=useRef(finished)
  useEffect(()=>{
    if(!room && finished && !previouslyFinished.current){
      recordDeviceGame({finished:Date.now(),mode:s.options?.quick?'Quick':'Classic',
        winner:standings(s)[0]+offset,count,opponent:level?'CPU · '+level:'Pass & play'})
    }
    previouslyFinished.current=finished
  },[s,finished,room,level,offset,count])
  const computerTurn=!!level && s.player!==human && !finished
  const controlsEnabled=room ? room.seat===s.player && !room.busy && room.match===s : !computerTurn
  useEffect(()=>{
    if(!level || !computerTurn || rolling!==null || travel || panel)return
    const timer=window.setTimeout(()=>{
      if(!s.die){
        setRolling(1+Math.floor(Math.random()*6))
        return
      }
      const piece=computerChoice(s,level,human)
      if(piece===null)return
      const button=boardRef.current?.querySelector<HTMLButtonElement>('[data-token="'+s.player+'-'+piece+'"]')
      const result=move(s,piece)
      if(button)animateMove(piece,button,result)
      else set(result)
    },550)
    return ()=>window.clearTimeout(timer)
  },[level,human,computerTurn,s,rolling,travel,panel])
  const ranks=standings(s)
  const watching=room && ranks.includes(room.seat)
  const playerName=(p:number)=>room?.players[p]?.name ?? names[seat(p)]
  const menuLink=<a className="backLink" href="./" onClick={()=>sessionStorage.removeItem('ludu-active-room')}>Main menu</a>
  function playerRow(p:Player){
    const rank=ranks.indexOf(p)
    const member=room?.players[p]
    return <div className={'row '+colors[seat(p)]} key={p}>
      <i className="playerChip" aria-hidden="true"/>
      <b>{playerName(p)}{level && p!==human?' (CPU)':room?.seat===p || (level && p===human)?' (you)':''}
        {member&&<small className="presence">{names[seat(p)]} · {member.bot?'CPU · '+member.bot:member.online?'Online':'Offline · AI'}</small>}
      </b>
      {rank>=0?<span className="place">{places[rank]}</span>:<span>{s.pieces[p].filter(n=>n===56).length} / {s.options?.quick?1:4} home</span>}
    </div>
  }
  function teamRows(){
    const order=finished && s.player>=2 ? [1,0] : [0,1]
    return order.map(index=>{
      const members=teams[index]
      const score=members.reduce<number>((sum,p)=>sum+s.pieces[p].filter(n=>n===56).length,0)
      return <section className="teamScore" key={index}>
        <h3>{teamName(members[0])} · {score}/8 home</h3>
        {members.map(playerRow)}
      </section>
    })
  }
  if(finished){
    const winner=s.teamUp?s.player:ranks[0]
    return <main className="lobby">{celebrate.current&&<Confetti/>}<section className="players results">
      <div className="resultHeading"><small>MATCH RESULTS</small><SoundButton/></div>
      <h1 className={colors[seat(winner)]}>{s.teamUp?teamName(winner):playerName(winner)} wins!</h1>
      {s.teamUp?teamRows():ranks.map(playerRow)}
      {room?<div className="votes">
        <p>{room.players.filter(p=>p.vote).length} / {room.players.filter(p=>!p.bot).length} want a rematch</p>
        <p>{room.players.filter(p=>p.vote).map(p=>p.name).join(', ')}</p>
        <button className="primary" disabled={room.busy} onClick={()=>room.act('rematch')}>{room.players[room.seat].vote?'Withdraw vote':'Vote for rematch'}</button>
      </div>:<button className="primary" onClick={()=>{silence();set(fresh(count,false,options))}}>Play again</button>}
      {menuLink}
    </section></main>
  }
  const playing=s.pieces.map((_,p)=>p as Player).filter(p=>!ranks.includes(p))
  function diceTray(corner:Player){
    const player=playerAt(cornerSeat(corner)) as Player
    if(player<0 || player>=s.pieces.length)return null
    const active=s.player===player && !finished
    const spinning=active && (rolling!==null || onlineRoll===player)
    const ready=active && controlsEnabled && !travel && !s.die && !spinning
    const value=(spinning && (rolling ?? room?.match.lastRolls?.[player])) || (travel?.result.lastRolls?.[player]) || (active && s.die) || s.lastRolls?.[player] || 1
    return <div className={'diceTray '+(corner===0||corner===3?'leftTray ':'rightTray ')+colors[seat(player)]+(active?' current':'')+(ready?' ready':'')+(spinning?' spinning':'')}>
      {room?<Badge member={room.players[player]}/>:<span className="playerChip" aria-hidden="true"/>}
      <div className="trayLabel"><strong>{playerName(player)}</strong><small>{room&&active&&!room.players[player].bot?<Countdown remaining={room.remaining} version={room.version}/>:null}{ranks.includes(player)?places[ranks.indexOf(player)]:spinning?'Rolling…':active&&(computerTurn||room?.players[player].bot)?(travel?'Moving…':'Thinking…'):room && room.seat!==player && active?'Their turn':ready?'Tap to roll':active&&travel?'Moving…':active?'Choose a piece':finished?'Game over':'Waiting'}</small></div>
      <button className="rollDie" disabled={!ready} aria-label={names[seat(player)]+', roll die. Showing '+value} onClick={()=>room?room.act('roll'):setRolling(1+Math.floor(Math.random()*6))}>
        <Cube face={Number.isInteger(value)&&value>=1&&value<=6?value:1}/>
      </button>
    </div>
  }
  const cells=new Map<string,{p:number,i:number}[]>()
  s.pieces.forEach((row,p)=>row.forEach((n,i)=>{
    if(n===-1 || n===56) return
    const point=boardPoint(n,viewSeat(p),i)
    const key=point.join(',')
    cells.set(key,[...(cells.get(key)||[]),{p,i}])
  }))
  function pawn(p:number,i:number){
    const legal=controlsEnabled&&!travel&&!!s.die&&owner===p&&target(s,i)!==null
    return <button key={p+','+i} data-token={p+'-'+i} className={'piece '+colors[seat(p)]+(legal?' legal':'')} style={travel?.player===p&&travel.piece===i?{visibility:'hidden'}:undefined} disabled={!legal} aria-label={names[seat(p)]+' piece '+(i+1)} onClick={event=>startMove(i,event.currentTarget)}><span/></button>
  }
  return <main><header><div className="brand"><span className="brandMark"><Die value={5}/></span><h1>Ludu <em>Club</em></h1></div><Fullscreen/><SoundButton/><button className="rulesButton" onClick={()=>show('rules')}><b aria-hidden="true">?</b> Game rules</button></header>
    <div className="layout"><section className="table" aria-label="Ludu board"><div className="tableHeading"><h2>Game table</h2><span>{room?(s.teamUp?teamName(room.seat):room.live?'Live':'Polling')+' · '+names[seat(room.seat)]:level?'You: '+names[color]+' · '+level:'Pass & play · '+count+' players'}</span></div><div className="trayPair">{diceTray(0)}{diceTray(1)}</div><div className="frame"><div className="board" ref={boardRef}>
    {palette.map((color,i)=>{
      const p=playerAt(cornerSeat(i))
      return <div key={color} className={'yard '+color} style={{gridColumn:(i===0||i===3?'1':'10')+' / span 6',gridRow:(i<2?'1':'10')+' / span 6'}}><div className="yardInset">{[0,1,2,3].map(n=><div className="socket" data-yard={p+'-'+n} key={n}>{p>=0 && p<s.pieces.length && s.pieces[p][n]===-1 && pawn(p,n)}</div>)}</div></div>
    })}
    {Array.from({length:225},(_,k)=>{
      const x=k%15,y=Math.floor(k/15), key=x+','+y
      const t=track.findIndex(([a,b])=>a===x&&b===y)
      const middle=x>=6&&x<=8&&y>=6&&y<=8
      let color=t>=0&&t%13===0?palette[Math.floor(t/13)]:''
      if(t<0&&!middle) color=y===7?(x<7?palette[0]:palette[2]):x===7?(y<7?palette[1]:palette[3]):''
      const pieces=cells.get(key)||[]
      if(t<0&&!middle&&!color&&!pieces.length)return null
      return <div key={k} className={'cell '+color+(middle?' center':'')+(t<0&&!middle&&!color?' nest':'')} style={{gridColumn:x+1,gridRow:y+1}}>
      {t>=0&&safe(t)&&<span aria-hidden="true">✦</span>}
      {pieces.length>0&&<div className={'pieces count'+pieces.length}>{pieces.map(({p,i})=>pawn(p,i))}</div>}</div>
    })}
    {s.pieces.map((row,p)=>row.map((position,i)=>{
      if(position!==56)return null
      const [x,y]=boardPoint(position,viewSeat(p),i)
      return <span key={p+'-'+i} data-token={p+'-'+i} role="img" aria-label={names[seat(p)]+' piece '+(i+1)+' home'}
        className={'piece homeGuti '+colors[seat(p)]} style={{left:(x+.5)*100/15+'%',top:(y+.5)*100/15+'%',transform:'translate(-50%,-50%) scale('+homeScale+')'}}>
        <span/>
      </span>
    }))}
    {travel&&<span ref={tokenRef} className={'piece movingGuti '+colors[seat(travel.player)]} aria-hidden="true"><span/></span>}
    {travel?.pause && travel.result.pieces[travel.player][travel.piece]===56 ?
      <strong aria-hidden="true" className="homeBurst" style={{animationDelay:travel.duration+'ms'}}>★ HOME! ★</strong>:null}
    <div className="hub" style={{transform:`rotate(${turns*90}deg)`}} aria-hidden="true"></div></div></div><div className="trayPair lower">{diceTray(3)}{diceTray(2)}</div></section>
    <aside>{ruleLabel(s.options)&&<div className="ruleLabel">{ruleLabel(s.options)}
      {s.options?.requireCapture&&<strong>{names[seat(owner)]} · {homeLocked(s,owner)?'Home locked':'Home open'}</strong>}
    </div>}{room&&<Reactions room={room}/>}<p className="matchMessage" role="status">{offset?displayMessage(s.message).replace(/\b(Magma|Volt)\b/g,name=>playerName(names.indexOf(name))):displayMessage(s.message)}</p>
    {s.teamUp && owner!==s.player && <p className="watching">{names[s.player]} is moving {names[owner]}’s guti.</p>}
    {watching&&<p className="watching">You finished {places[ranks.indexOf(room.seat)]}. Watching {playerName(s.player)}’s turn.</p>}
    <section className="players"><h3>{s.teamUp?'Team Up':ranks.length?'Live standings':'Players'}</h3>
      {s.teamUp?teamRows():ranks.map(playerRow)}
      {!s.teamUp&&playing.map(playerRow)}
    </section>
    {menuLink}
    {!room&&<button className="restart" onClick={()=>show('restart')}>Restart match</button>}</aside></div>
    {panel&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>show(null)}><h2>{panel==='rules'?'Game rules':'Restart match?'}</h2>{panel==='rules'?<p>{room&&'Your 30 seconds include rolling and choosing a guti. The server plays for you if time runs out. '}Roll a six to bring a piece out. A single legal piece moves automatically. Roll again after a six, a capture, or bringing a piece home. These bonuses give one extra roll per move. A third consecutive six is cancelled and ends your turn. {s.teamUp&&"Teammates share squares safely. "}Safe squares protect all guti. {s.options?.blocks?'You may pass an opposing stack of two or more same-color guti, but cannot land on it.':'Landing on opponents outside safe squares sends them back to the yard.'} {s.options?.requireCapture&&'Capture once to unlock the home lane. Until then keep circling. Teammates share this unlock.'} Pieces may share squares and pass each other. Follow your colored lane and reach the center by exact count. Finished guti stay in their matching center triangle. {s.options?.quick?"Quick starts with one guti out. The first player to bring one guti home wins.":s.teamUp?"Once your four guti are home, roll on your turn to move your teammate’s guti. The first team with all eight home wins.":"Bring all four home to secure your place. Finished players watch while others continue. The last remaining player takes the final place."}</p>:<p>This will clear the current match for all players.</p>}<button onClick={()=>show(null)}>{panel==='rules'?'Back to game':'Keep playing'}</button>{panel==='restart'&&<button onClick={()=>{silence();cancelHaptics();setRolling(null);setTravel(null);set(fresh(count,false,options));show(null)}}>Restart</button>}</dialog>}
  </main>
}
function App(){
  const [openedOffline]=useState(!navigator.onLine)
  const [roomId,setRoomId]=useState(()=>new URLSearchParams(location.search).get('room') || sessionStorage.getItem('ludu-active-room'))
  const [route,setRoute]=useState(()=>location.hash)
  useEffect(()=>{
    const sync=()=>setRoute(location.hash)
    window.addEventListener('hashchange',sync)
    return ()=>window.removeEventListener('hashchange',sync)
  },[])
  if(route==="#leaders"||route==="#profile")return <AccountPage leaders={route==="#leaders"}/>
  if(roomId&&openedOffline&&!navigator.onLine)return <main className="lobby"><section className="players">
    <h1>You’re offline</h1><p>Reconnect and reload to resume your room, or play locally.</p>
    <a href="./" onClick={()=>sessionStorage.removeItem('ludu-active-room')}>Play offline</a>
  </section></main>
  if(roomId)return <OnlineRoom id={roomId}>{room=><Game room={room}/>}</OnlineRoom>
  const [path,params]=route.split('?')
  const flags=new URLSearchParams(params)
  const options={quick:flags.has('quick'),blocks:flags.has('blocks'),requireCapture:flags.has('capture')}
  const suffix=params?'?'+params:''
  const solo=/^#computer-(Easy|Medium|Hard)(?:-(2|4)-(red|green|yellow|blue))?$/.exec(path)
  const level=difficulties.find(value=>value===solo?.[1])
  if(solo && level)return <Game key={route} options={options} suffix={suffix} level={level} count={Number(solo[2]??2)} color={colors.indexOf(solo[3]??'red')}/>
  const localCount=['#local','#local-3','#local-4'].indexOf(path)+2
  if(localCount>=2)return <Game key={route} options={options} suffix={suffix} count={localCount}/>
  return <GameMenu onRoom={id=>{sessionStorage.setItem('ludu-active-room',id);setRoomId(id)}}/>
}
createRoot(document.getElementById('root')!).render(<App/>)
