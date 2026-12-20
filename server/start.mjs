import { createServer } from 'node:http'
import sirv from 'sirv'
import { roomsApi } from './rooms.mjs'
const files=sirv('dist')
const rooms=roomsApi()
const port=Number(process.env.PORT || 3000)
createServer((req,res)=>rooms.handle(req,res,()=>files(req,res))).listen(port,'0.0.0.0',()=>console.log('Ludu Club listening on port '+port))
