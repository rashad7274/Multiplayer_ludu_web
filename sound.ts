const levels={roll:.45,step:.24,capture:.55,bonus:.38,home:.4,win:.35}
type Cue=keyof typeof levels
const key='ludu-sound'
export let enabled=true
try{enabled=localStorage.getItem(key)!=='off'}catch{}

let context:AudioContext | undefined
const clips=new Map<Cue,Promise<AudioBuffer|null>>()
const active=new Set<AudioBufferSourceNode>()
let generation=0

// Mobile browsers require audio to start from a user gesture.
function unlock(){
  if(!enabled || !window.AudioContext)return
  try{
    const ctx=context??=new AudioContext()
    if(ctx.state!=='running')void ctx.resume().catch(()=>{})
    for(const cue of Object.keys(levels) as Cue[]){
      if(clips.has(cue))continue
      clips.set(cue,fetch('/sounds/'+cue+(cue==='roll'?'.wav':'.mp3')).then(r=>r.arrayBuffer())
        .then(data=>ctx.decodeAudioData(data)).catch(()=>null))
    }
  }catch{/* Audio is optional. */}
}
window.addEventListener('click',unlock,true)
window.addEventListener('keydown',unlock,true)

export function silence(){
  generation++
  for(const source of active)source.stop()
  active.clear()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})

export function toggleSound(){
  enabled=!enabled
  try{localStorage.setItem(key,enabled?'on':'off')}catch{}
  if(enabled){unlock();void play('step')}
  else silence()
  return enabled
}

export async function play(cue:Cue,delay=0){
  const ctx=context
  if(!enabled || !ctx || document.hidden)return
  const id=generation
  const start=ctx.currentTime+delay/1000
  const buffer=await clips.get(cue)
  if(!buffer || id!==generation || ctx.state!=='running' || ctx.currentTime>start+.25)return
  const source=ctx.createBufferSource()
  const gain=ctx.createGain()
  source.buffer=buffer
  source.connect(gain).connect(ctx.destination)
  const at=Math.max(start,ctx.currentTime)
  gain.gain.value=levels[cue]
  if(cue==='win'){
    gain.gain.setValueAtTime(levels.win,at+1.4)
    gain.gain.linearRampToValueAtTime(0,at+2.5)
  }
  source.onended=()=>active.delete(source)
  active.add(source)
  source.start(at,0,cue==='win'?2.5:buffer.duration)
}
