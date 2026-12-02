import test from 'node:test';
import assert from 'node:assert/strict';
import {requestLan} from './lan.mjs';
test('Pages requests fail before contacting nonexistent room API',async()=>{
 await assert.rejects(requestLan('/api/rooms/create',{base:'https://sd5913.github.io',fetcher:()=>assert.fail('must not send request')}),/不是联机服务器/);
});
test('static HTML errors explain server setup rather than JSON parsing',async()=>{
 await assert.rejects(requestLan('/api/health',{base:'http://localhost:8000',fetcher:async()=>new Response('<html>404</html>',{status:404,headers:{'content-type':'text/html'}})}),/不是联机服务器/);
});
test('network errors and timeouts have actionable messages',async()=>{
 await assert.rejects(requestLan('/api/health',{base:'http://localhost:8080',fetcher:async()=>{throw new TypeError('fetch failed');}}),/无法连接局域网服务器/);
 await assert.rejects(requestLan('/api/health',{base:'http://localhost:8080',timeoutMs:5,fetcher:(_url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))))}),/响应超时/);
});
test('room errors and bearer auth remain intact',async()=>{
 await assert.rejects(requestLan('/api/rooms/join',{base:'http://localhost:8080',method:'POST',session:{token:'test-token'},data:{password:'test'},fetcher:async(_url,options)=>{assert.equal(options.headers.Authorization,'Bearer test-token');return new Response(JSON.stringify({error:'房间不存在'}),{status:404,headers:{'content-type':'application/json'}});}}),/房间不存在/);
});
