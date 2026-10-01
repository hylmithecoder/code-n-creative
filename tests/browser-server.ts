import { createStaticHandler } from '../server/static'
const staticHandler=createStaticHandler({dir:'out'})
Bun.serve({hostname:'127.0.0.1',port:4178,fetch:req=>staticHandler(req,new URL(req.url))})
