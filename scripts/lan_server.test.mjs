import test from 'node:test';
import assert from 'node:assert/strict';
import {createLanServer} from './lan_server.mjs';

test('LAN rooms authenticate players and keep their roles across level changes',async t=>{
  const server=createLanServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  }));
  const address=server.address();
  const base=`http://127.0.0.1:${address.port}`;
  const health=await fetch(`${base}/api/health`);assert.equal(health.status,200);assert.deepEqual(await health.json(),{service:'sendhome-lan',ok:true});
  const page=await fetch(`${base}/game/`);
  assert.equal(page.status,200);
  assert.match(await page.text(),/id="lan-create"/);
  const post=async(path,data,token)=>{
    const headers={'Content-Type':'application/json'};
    if(token)headers.Authorization=`Bearer ${token}`;
    const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(data)});
    return {status:response.status,body:await response.json()};
  };
  const create=await post('/api/rooms/create',{password:'reef-42',levelId:'level-1'});
  assert.equal(create.status,201);
  const {roomId,token:hostToken}=create.body;

  const wrongPassword=await post('/api/rooms/join',{password:'wrong-pass',levelId:'level-1'});
  assert.equal(wrongPassword.status,404);
  const [playerB,playerC]=await Promise.all([
    post('/api/rooms/join',{password:'reef-42',levelId:'level-1'}),
    post('/api/rooms/join',{password:'reef-42',levelId:'level-1'})
  ]);
  assert.deepEqual([playerB.body.role,playerC.body.role].sort(),[1,2]);
  const full=await post('/api/rooms/join',{password:'reef-42',levelId:'level-1'});
  assert.equal(full.status,409);

  const clientSnapshot=await post(`/api/rooms/snapshot?roomId=${roomId}`,{fish:[]},playerB.body.token);
  assert.equal(clientSnapshot.status,403);
  const hostSnapshot=await post(`/api/rooms/snapshot?roomId=${roomId}`,{fish:[]},hostToken);
  assert.equal(hostSnapshot.status,200);
  const inputRole=playerB.body.role;
  const input=await post(`/api/rooms/input?roomId=${roomId}`,{input:{axis:1}},playerB.body.token);
  assert.equal(input.status,200);

  const eventResponse=await fetch(`${base}/api/rooms/events?roomId=${roomId}`,{headers:{Authorization:`Bearer ${playerB.body.token}`}});
  assert.equal(eventResponse.status,200);
  assert.match(eventResponse.headers.get('content-type'),/text\/event-stream/);
  const reader=eventResponse.body.getReader();
  const initialEvent=await reader.read();
  assert.match(new TextDecoder().decode(initialEvent.value),/"snapshot":\{"fish":\[\]\}/);
  const updatedSnapshot=await post(`/api/rooms/snapshot?roomId=${roomId}`,{fish:[{x:42}]},hostToken);
  assert.equal(updatedSnapshot.status,200);
  const pushedEvent=await reader.read();
  assert.match(new TextDecoder().decode(pushedEvent.value),/"x":42/);

  const stateResponse=await fetch(`${base}/api/rooms/state?roomId=${roomId}`,{headers:{Authorization:`Bearer ${hostToken}`}});
  const state=await stateResponse.json();
  assert.equal(state.players.filter(Boolean).length,3);
  assert.equal(state.inputs[inputRole].axis,1);
  assert.equal(state.snapshot,null);

  const roomPath=(action,round)=>`/api/rooms/${action}?roomId=${roomId}&round=${round}`;
  assert.equal((await post(roomPath('level',0),{levelId:'level-2'},playerB.body.token)).status,403);
  assert.equal((await post(roomPath('level',0),{levelId:'not-a-level'},hostToken)).status,400);
  assert.equal((await post(roomPath('action',0),{type:'reset'},playerB.body.token)).status,200);
  const moved=await post(roomPath('level',0),{levelId:'level-2'},hostToken);
  assert.equal(moved.status,200);
  assert.equal(moved.body.round,1);
  const switchEvent=await reader.read();
  assert.match(new TextDecoder().decode(switchEvent.value),/"levelId":"level-2","round":1,"snapshot":null/);
  const guestToken=playerB.body.token;
  assert.equal((await post(roomPath('input',1),{input:{axis:1,jump:true}},guestToken)).status,200);
  assert.equal((await post(roomPath('input',1),{input:{axis:0}},guestToken)).status,200);
  assert.equal((await post(roomPath('action',1),{type:'pause'},guestToken)).status,200);
  const combined=await post(roomPath('snapshot',1)+'&controls=1',{fish:[{x:42}]},hostToken);
  assert.equal(combined.body.inputs[inputRole].axis,0);
  assert.equal(combined.body.inputs[inputRole].jump,true);
  assert.equal(combined.body.action.type,'pause');
  const afterConsumption=await post(roomPath('snapshot',1)+'&controls=1',{fish:[{x:42}]},hostToken);
  assert.equal(afterConsumption.body.inputs[inputRole].jump,false);
  assert.equal(afterConsumption.body.action,null);
  await reader.cancel();

  const get=(action,round,token)=>fetch(base+roomPath(action,round),{headers:{Authorization:`Bearer ${token}`}});
  for(const {role,token} of [create.body,playerB.body,playerC.body]){
    const resumed=await get('session',0,token);
    assert.equal(resumed.status,200);
    const room=await resumed.json();
    assert.equal(room.levelId,'level-2');
    assert.equal(room.role,role);
    assert.deepEqual(room.players,[true,true,true]);
  }
  const newState=await (await get('state',1,hostToken)).json();
  assert.equal(newState.action,null);
  assert.ok(newState.inputs.every(input=>input.axis===0));
  assert.equal((await post(roomPath('snapshot',0),{fish:[{x:42}]},hostToken)).status,409);
  assert.equal((await post(roomPath('input',0),{input:{axis:1}},playerB.body.token)).status,409);
  assert.equal((await post(roomPath('action',0),{type:'reset'},playerB.body.token)).status,409);
  assert.equal((await post(roomPath('snapshot',1),{fish:[{x:9}]},hostToken)).status,200);
  assert.equal((await post(roomPath('input',1),{input:{axis:-1}},playerB.body.token)).status,200);
  const next=await post(roomPath('level',1),{levelId:'level-3'},hostToken);
  assert.equal(next.body.levelId,'level-3');
  assert.equal(next.body.round,2);
  assert.deepEqual(next.body.players,[true,true,true]);
});
