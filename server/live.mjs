import {WebSocketServer, WebSocket} from 'ws'

// One scheduled refresh per active room, regardless of the number of spectators.
export function liveRooms(authorize,refresh){
  const channels=new Map()
  const wss=new WebSocketServer({noServer:true,maxPayload:256,perMessageDeflate:false})
  function notify(id){
    const room=channels.get(id)
    if(!room)return
    clearTimeout(room.timer)
    if(room.running){room.dirty=true;return}
    room.timer=setTimeout(()=>run(id,room),0)
  }
  async function run(id,room){
    if(channels.get(id)!==room)return
    room.running=true
    let delay=6000
    try{
      delay=await refresh(id,[...room.clients])
    }catch{
      for(const peer of room.clients)peer.ws.close(1011,'Sync failed')
    }finally{
      room.running=false
      if(channels.get(id)===room){
        room.timer=setTimeout(()=>run(id,room),room.dirty?0:delay)
        room.dirty=false
      }
    }
  }
  function upgrade(req,socket,head){
    if(req.url!=='/api/live')return
    let origin
    try{origin=new URL(req.headers.origin)}catch{return socket.destroy()}
    if(origin.host!==req.headers.host || !['http:','https:'].includes(origin.protocol))return socket.destroy()
    wss.handleUpgrade(req,socket,head,ws=>{
      ws.on('error',()=>ws.terminate())
      const timer=setTimeout(()=>ws.terminate(),9000)
      ws.once('close',()=>clearTimeout(timer))
      ws.once('message',async (data,binary)=>{
        ws.on('message',()=>ws.close(1008))
        try{
          if(binary)return ws.close(1008)
          const {id,token}=JSON.parse(data.toString())
          if(typeof id!=='string'||!/^([a-f0-9]{24}|[A-HJ-NP-Z2-9]{6})$/.test(id)||
             typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token))return ws.close(1008)
          const key=await authorize(id,token,req)
          if(ws.readyState!==WebSocket.OPEN)return
          clearTimeout(timer)
          const room=channels.get(id)??{clients:new Set()}
          channels.set(id,room)
          const peer={ws,key,req,alive:true}
          room.clients.add(peer)
          ws.on('pong',()=>{peer.alive=true})
          ws.once('close',()=>{
            room.clients.delete(peer)
            if(!room.clients.size){
              clearTimeout(room.timer)
              channels.delete(id)
            }
          })
          notify(id)
        }catch(error){ws.close(error?.status?1008:1011)}
      })
    })
  }
  let server,heartbeat
  function attach(http){
    server=http
    server.on('upgrade',upgrade)
    heartbeat=setInterval(()=>{
      for(const room of channels.values())for(const peer of room.clients){
        if(!peer.alive || peer.ws.bufferedAmount>65536){peer.ws.terminate();continue}
        peer.alive=false
        peer.ws.ping()
      }
    },12000)
    heartbeat.unref()
  }
  function close(){
    server?.off('upgrade',upgrade)
    clearInterval(heartbeat)
    for(const room of channels.values())clearTimeout(room.timer)
    channels.clear()
    for(const ws of wss.clients)ws.terminate()
    wss.close()
  }
  return {attach,notify,close}
}
