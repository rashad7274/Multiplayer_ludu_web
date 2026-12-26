import { defineConfig } from 'vite'
import { roomsApi } from './server/rooms.mjs'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

function offlineBuild(){
  const template=readFileSync('service-worker.js','utf8')
  const files=readdirSync('dist',{recursive:true}).filter(path=>
    /^(index\.html|manifest\.webmanifest|icon-\d+\.png|assets\/.*\.(js|css)|sounds\/.*\.(wav|mp3))$/.test(path)
  ).sort()
  const hash=createHash('sha256').update(template)
  for(const file of files)hash.update(file).update(readFileSync('dist/'+file))
  writeFileSync('dist/sw.js',template.replace('BUILD_ID',JSON.stringify(hash.digest('hex')))
    .replace('BUILD_FILES',JSON.stringify(files.map(file=>'/'+file))))
}
function attach(server){
  const rooms=roomsApi()
  if(server.httpServer)rooms.attach(server.httpServer)
  server.middlewares.use(rooms.handle)
  server.httpServer?.once('close',rooms.close)
}
export default defineConfig({server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.ludu/**','**/*.sqlite*']}},plugins:[{name:'ludu-offline',apply:'build',closeBundle:offlineBuild},{name:'ludu-rooms',configureServer:attach,configurePreviewServer:attach}]})
