// WebSocket carries snapshots only. Actions remain versioned, one-shot HTTP requests.
export function followRoom<T extends {id:string,version:number}>(
  id:string,token:string,read:()=>Promise<T>,receive:(data:T)=>void,
  status:(connected:boolean)=>void,failed:(error:unknown)=>boolean
){
  let stopped=false,connected=false,reading=false,attempt=0
  let poll=0,retry=0,watchdog=0
  let socket:WebSocket|undefined
  async function sync(){
    if(stopped||connected||reading)return
    reading=true
    try{
      const snapshot=await read()
      if(!stopped&&!connected)receive(snapshot)
    }catch(error){
      if(!stopped&&!connected && failed(error))return stop()
    }finally{reading=false}
    if(!connected&&!stopped)poll=window.setTimeout(sync,document.hidden?4000:1100)
  }
  function disconnected(){
    clearTimeout(watchdog)
    socket=undefined
    if(stopped)return
    connected=false
    status(false)
    clearTimeout(poll)
    void sync()
    clearTimeout(retry)
    const delay=Math.min(30000,1000*2**Math.min(attempt++,5))
    retry=window.setTimeout(connect,delay+Math.random()*500)
  }
  function connect(){
    if(stopped||socket)return
    let ws:WebSocket
    try{
      ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/live')
    }catch{return disconnected()}
    socket=ws
    const arm=(ms:number)=>{
      clearTimeout(watchdog)
      watchdog=window.setTimeout(()=>{
        if(socket!==ws)return
        disconnected()
        ws.close()
      },ms)
    }
    arm(6000)
    ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({id,token}))}
    ws.onmessage=event=>{
      if(socket!==ws||stopped)return
      let data:T
      try{data=JSON.parse(event.data)}catch{ws.close();return}
      if(data.id!==id||!Number.isInteger(data.version)){ws.close();return}
      clearTimeout(poll)
      arm(16000)
      attempt=0
      if(!connected)status(true)
      connected=true
      receive(data)
    }
    ws.onclose=()=>{if(socket===ws)disconnected()}
  }
  function resume(){
    if(document.hidden||stopped)return
    clearTimeout(retry)
    if(!connected)connect()
  }
  function offline(){
    const old=socket
    disconnected()
    old?.close()
  }
  function stop(){
    stopped=true
    clearTimeout(poll)
    clearTimeout(retry)
    clearTimeout(watchdog)
    socket?.close()
    socket=undefined
    window.removeEventListener('online',resume)
    window.removeEventListener('offline',offline)
    document.removeEventListener('visibilitychange',resume)
  }
  window.addEventListener('online',resume)
  window.addEventListener('offline',offline)
  document.addEventListener('visibilitychange',resume)
  poll=window.setTimeout(sync,850)
  connect()
  return stop
}
