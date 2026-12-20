import { defineConfig } from 'vite'
import { roomsApi } from './server/rooms.mjs'
function attach(server){
  const rooms=roomsApi()
  server.middlewares.use(rooms.handle)
  server.httpServer?.once('close',rooms.close)
}
export default defineConfig({server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.ludu/**','**/*.sqlite*']}},plugins:[{name:'ludu-rooms',configureServer:attach,configurePreviewServer:attach}]})
