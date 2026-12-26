import {useCallback,useEffect,useState,useSyncExternalStore} from 'react'

type InstallPrompt=Event & {prompt:()=>Promise<void>}
let install:InstallPrompt|undefined
let update:ServiceWorker|undefined
let offlineReady=false
let revision=0
const listeners=new Set<()=>void>()
function refresh(){
  revision++
  listeners.forEach(fn=>fn())
}
function subscribe(fn:()=>void){
  listeners.add(fn)
  return ()=>{listeners.delete(fn)}
}
function useMobile(){
  useSyncExternalStore(subscribe,()=>revision)
}
let vibration=false
try{vibration=localStorage.getItem('ludu-haptics')==='on'}catch{}
const timers=new Set<number>()
export function cancelHaptics(){
  timers.forEach(t=>clearTimeout(t))
  timers.clear()
}
export function pulse(pattern:number|number[],delay=0){
  if(!vibration || !navigator.vibrate || document.hidden)return
  const timer=window.setTimeout(()=>{
    timers.delete(timer)
    if(vibration && !document.hidden)navigator.vibrate(pattern)
  },delay)
  timers.add(timer)
}
function toggleVibration(){
  vibration=!vibration
  try{localStorage.setItem('ludu-haptics',vibration?'on':'off')}catch{}
  if(vibration)pulse(25)
  else{cancelHaptics();navigator.vibrate(0)}
  refresh()
}
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  install=event as InstallPrompt
  refresh()
})
window.addEventListener('appinstalled',()=>{install=undefined;refresh()})
window.addEventListener('online',refresh)
window.addEventListener('offline',refresh)
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelHaptics()})
if(import.meta.env.PROD && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>{
    function check(){
      if(reg.waiting && navigator.serviceWorker.controller)update=reg.waiting
      refresh()
    }
    function watch(){
      reg.installing?.addEventListener('statechange',check)
      check()
    }
    watch()
    reg.addEventListener('updatefound',watch)
    navigator.serviceWorker.ready.then(()=>{offlineReady=true;refresh()})
    window.addEventListener('online',()=>void reg.update().catch(()=>{}))
  }).catch(()=>{offlineReady=false;refresh()})
}
export function Fullscreen(){
  const [full,setFull]=useState(!!document.fullscreenElement)
  const [error,setError]=useState(false)
  useEffect(()=>{
    const sync=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',sync)
    return ()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  if(!document.fullscreenEnabled)return null
  const label=full?'Exit fullscreen':'Fullscreen'
  return <button className="rulesButton expand" aria-label={label} title={label} aria-pressed={full}
    onClick={async()=>{
      try{
        setError(false)
        if(document.fullscreenElement)await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      }catch{setError(true)}
    }}>
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={full?'M2 7h5V2m6 0v5h5M2 13h5v5m6 0v-5h5':'M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5'}/>
    </svg>
    {error&&<span role="alert">Fullscreen unavailable</span>}
  </button>
}

export function MobileTools(){
  useMobile()
  const [help,setHelp]=useState(false)
  const standalone=matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?:boolean}).standalone
  return <div className="mobileTools">
    <div>
      {!standalone&&<button onClick={async()=>{
        const prompt=install
        if(!prompt){setHelp(!help);return}
        install=undefined
        refresh()
        try{await prompt.prompt()}catch{setHelp(true)}
      }}>{install?'Install app':'How to install'}</button>}
      {typeof navigator.vibrate==='function'&&<button aria-pressed={vibration} onClick={toggleVibration}>Haptics {vibration?'on':'off'}</button>}
      <Fullscreen/>
    </div>
    {help&&<p>{!import.meta.env.PROD?'Use the production build to install and play offline. ':''}On iPhone or iPad, open in Safari and choose Share → Add to Home Screen. On Android, open the browser menu and choose Install app or Add to Home screen.</p>}
    {offlineReady&&<small>✓ Ready for offline play</small>}
    {update&&<button onClick={()=>{
      navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true})
      update?.postMessage('activate-update')
    }}>Update available · Reload</button>}
  </div>
}
export function useOnline(){
  const [online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{
    const sync=()=>setOnline(navigator.onLine)
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    return ()=>{window.removeEventListener('online',sync);window.removeEventListener('offline',sync)}
  },[])
  const onOffline=useCallback(()=>setOnline(false),[])
  useEffect(()=>{
    if(online)return
    let live=true
    const timer=window.setInterval(async()=>{
      if(document.hidden || !navigator.onLine)return
      try{
        const response=await fetch('/api/account',{cache:'no-store',signal:AbortSignal.timeout(4000)})
        if(live && response.ok)setOnline(true)
      }catch{/* Retry when the connection returns. */}
    },10000)
    return ()=>{live=false;clearInterval(timer)}
  },[online])
  return {online,onOffline}
}
