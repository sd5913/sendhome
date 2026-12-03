import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import http from 'node:http';
import {networkInterfaces} from 'node:os';
import {readFile,stat} from 'node:fs/promises';
import {extname,join,normalize,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const MAX_BODY_BYTES=128*1024;
const ROOM_TTL=6*60*60*1000;
const MEMBER_TIMEOUT=15000;
const INPUT_TIMEOUT=1000;
const JUMP_BUFFER=200;

function send(res,status,body,type='application/json; charset=utf-8'){
  const data=Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body);
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});
  res.end(data);
}

async function readJson(req){
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BODY_BYTES)throw Object.assign(Error('request body too large'),{status:413});
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(Error('invalid JSON'),{status:400});}
}

function hashPassword(password,salt){
  return scryptSync(password,salt,32);
}

function matchesPassword(room,password){
  const candidate=hashPassword(password,room.salt);
  return timingSafeEqual(candidate,room.passwordHash);
}

function newToken(){return randomBytes(32).toString('hex');}

export function createLanServer(){
  const rooms=new Map();
  const levelIds=readFile(join(root,'levels/index.json'),'utf8')
    .then(data=>new Set(JSON.parse(data).map(level=>level.id)));
  const server=http.createServer(async(req,res)=>{
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
    const url=new URL(req.url,'http://lan.local');
    try{
      if(req.method==='GET'&&url.pathname==='/api/health')return send(res,200,{service:'sendhome-lan',ok:true});
      if(req.method==='POST'&&url.pathname==='/api/rooms/create'){
        const data=await readJson(req);
        const password=String(data.password||'');
        if(password.length<4||password.length>64)return send(res,400,{error:'房间密码长度需为 4 到 64 个字符'});
        if(typeof data.levelId!=='string'||!/^[a-z0-9-]+$/.test(data.levelId))return send(res,400,{error:'无效的关卡'});
        for(const room of rooms.values())if(matchesPassword(room,password))return send(res,409,{error:'这个密码已被其他房间使用，请换一个'});
        const id=randomBytes(12).toString('hex'),salt=randomBytes(16),token=newToken();
        const room={id,levelId:data.levelId,round:0,salt,passwordHash:hashPassword(password,salt),members:[null,null,null],inputs:[null,null,null],snapshot:null,action:null,clients:new Map(),updated:Date.now(),createdAt:Date.now()};
        room.members[0]={token,lastSeen:Date.now()};
        rooms.set(id,room);
        return send(res,201,{roomId:id,token,role:0,levelId:room.levelId,round:room.round});
      }
      if(req.method==='POST'&&url.pathname==='/api/rooms/join'){
        const data=await readJson(req);
        const password=String(data.password||''),levelId=data.levelId;
        if(password.length<4||password.length>64)return send(res,400,{error:'请输入 4 到 64 个字符的房间密码'});
        let room=null;
        for(const candidate of rooms.values())if(matchesPassword(candidate,password)){room=candidate;break;}
        if(!room)return send(res,404,{error:'房间不存在，请检查密码或确认主机已创建房间'});
        if(levelId!==room.levelId)return send(res,409,{error:'关卡不一致，请先选择与房主相同的关卡'});
        const role=[1,2].find(candidate=>!room.members[candidate]||Date.now()-room.members[candidate].lastSeen>=MEMBER_TIMEOUT);
        if(role===undefined)return send(res,409,{error:'房间已满，鱼 B 和鱼 C 都已有玩家'});
        const token=newToken();
        for(const [client,assigned] of room.clients)if(assigned===role){
          room.clients.delete(client);
          client.end();
        }
        room.members[role]={token,lastSeen:Date.now()};
        room.inputs[role]=null;
        broadcastRoom(room);
        return send(res,200,{roomId:room.id,token,role,levelId:room.levelId,round:room.round});
      }
      if(url.pathname.startsWith('/api/rooms/')){
        const roomId=url.searchParams.get('roomId')||'';
        const room=rooms.get(roomId);
        if(!room)return send(res,404,{error:'房间已关闭或不存在'});
        const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
        const role=room.members.findIndex(member=>member&&member.token===token);
        if(role<0)return send(res,401,{error:'房间登录已失效，请重新加入'});
        room.members[role].lastSeen=Date.now();
        if(req.method==='GET'&&url.pathname==='/api/rooms/session'){
          return send(res,200,{...roomUpdate(room),role});
        }
        const round=url.searchParams.get('round')??'0';
        if(req.method==='POST'&&url.pathname==='/api/rooms/level'){
          if(role!==0)return send(res,403,{error:'只有房主可以为房间切换关卡'});
          const data=await readJson(req);
          if(!(await levelIds).has(data.levelId))return send(res,400,{error:'无效的关卡'});
          if(round!==String(room.round))return send(res,409,{error:'房间已经切换关卡'});
          if(data.levelId!==room.levelId){
            room.levelId=data.levelId;
            room.round++;
            room.snapshot=null;
            room.inputs.fill(null);
            room.action=null;
            room.updated=Date.now();
            broadcastRoom(room);
          }
          return send(res,200,roomUpdate(room));
        }
        const freshRound=()=>round===String(room.round)&&room.members[role]?.token===token;
        const stale=()=>send(res,409,{error:'房间已经切换关卡'});
        if(req.method==='GET'&&url.pathname==='/api/rooms/events'){
          if(role===0)return send(res,403,{error:'房主使用状态接口'});
          res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
          res.flushHeaders();
          room.clients.set(res,role);
          res.write(`data: ${JSON.stringify(roomUpdate(room))}\n\n`);
          req.on('close',()=>room.clients.delete(res));
          return;
        }
        if(req.method==='POST'&&url.pathname==='/api/rooms/input'){
          const data=await readJson(req),input=data.input||{};
          if(!freshRound())return stale();
          const now=Date.now();
          const previousJump=room.inputs[role]?.jumpAt??-Infinity;
          room.inputs[role]={jumpAt:input.jump?now:previousJump,axis:Math.max(-1,Math.min(1,Number(input.axis)||0)),dash:!!input.dash,at:now};
          return send(res,200,{ok:true});
        }
        if(req.method==='POST'&&url.pathname==='/api/rooms/snapshot'){
          if(role!==0)return send(res,403,{error:'只有房主可以同步游戏状态'});
          const snapshot=await readJson(req);
          if(!freshRound())return stale();
          room.snapshot=snapshot;room.updated=Date.now();
          broadcastRoom(room);
          return send(res,200,{ok:true,...(url.searchParams.has('controls')?hostControls(room):{})});
        }
        if(req.method==='POST'&&url.pathname==='/api/rooms/action'){
          const data=await readJson(req);
          if(!freshRound())return stale();
          if(!['pause','reset'].includes(data.type))return send(res,400,{error:'无效的房间操作'});
          room.action={type:data.type,at:Date.now()};
          return send(res,200,{ok:true});
        }
        if(req.method==='GET'&&url.pathname==='/api/rooms/state'){
          const controls=role===0&&freshRound()?hostControls(room):{};
          return send(res,200,{...roomUpdate(room),snapshot:null,...controls});
        }
      }
      let pathname=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/,'');
      let file=resolve(join(root,normalize(pathname)));
      if(file!==root&&!file.startsWith(root+sep))return send(res,403,'Forbidden','text/plain');
      try{
        const info=await stat(file);if(info.isDirectory())file=join(file,'index.html');
        const data=await readFile(file);return send(res,200,data,mime[extname(file)]||'application/octet-stream');
      }catch{return send(res,404,'Not Found','text/plain');}
    }catch(error){
      return send(res,error.status||500,{error:error.status?error.message:'服务器内部错误'});
    }
  });
  const cleanup=setInterval(()=>{
    const now=Date.now();
    for(const [id,room] of rooms)if(now-room.updated>ROOM_TTL)rooms.delete(id);
  },60*60*1000);
  cleanup.unref();
  return server;
}

// Deliver a jump once, even when a release packet arrives before the next host tick.
function hostControls(room){
  const now=Date.now();
  const inputs=room.inputs.map(input=>{
    if(!input||now-input.at>=INPUT_TIMEOUT)return {axis:0,jump:false,dash:false,at:0};
    const jump=now-input.jumpAt<JUMP_BUFFER;
    input.jumpAt=-Infinity;
    return {axis:input.axis,jump,dash:input.dash,at:input.at};
  });
  const action=room.action;
  room.action=null;
  return {inputs,action,players:room.members.map(Boolean)};
}

function roomUpdate(room){
  return {levelId:room.levelId,round:room.round,snapshot:room.snapshot,players:room.members.map(Boolean),updated:room.updated};
}

function broadcastRoom(room){
  if(room.clients.size===0)return;
  const message=`data: ${JSON.stringify(roomUpdate(room))}\n\n`;
  for(const [client,role] of room.clients){
    if(room.members[role])room.members[role].lastSeen=Date.now();
    if(!client.write(message)){
      room.clients.delete(client);
      client.destroy();
    }
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT)||8080;
  const server=createLanServer();
  server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`端口 ${port} 已被占用，请停止占用该端口的程序或设置 PORT 使用另一端口。`:error.message);process.exitCode=1;});
  server.listen(port,'0.0.0.0',()=>{
    console.log(`主机本机：http://localhost:${port}/game/`);
    for(const list of Object.values(networkInterfaces()))for(const address of list||[])if(address.family==='IPv4'&&!address.internal)console.log(`同一局域网的队友打开：http://${address.address}:${port}/game/`);
    console.log('所有人须打开主机地址；GitHub Pages 和 Python 静态服务器只支持单机。保持此终端运行。');
  });
}
