// Same-origin LAN API: Pages and static file servers cannot host room APIs.
const messages={
 static:['当前页面不是联机服务器。请在一台主机运行 node scripts/lan_server.mjs，所有人打开它输出的同一个局域网地址（不是 GitHub Pages 或 Python 静态预览）。','This page has no LAN server. Run node scripts/lan_server.mjs on the host and open its LAN URL on every computer, not GitHub Pages or a Python static preview.'],
 network:['无法连接局域网服务器：请确认主机服务仍在运行、同一 Wi-Fi、地址和端口正确，再检查主机防火墙及 Wi-Fi 设备隔离。','Cannot reach the LAN server. Check the running host, same Wi-Fi, host address and port, firewall and Wi-Fi client isolation.'],
 timeout:['服务器响应超时，请检查主机服务和局域网连接后重试。','Server timed out. Check the host and LAN connection, then retry.'],
 response:['联机接口返回了无法识别的数据，请确认打开的是主机输出的地址。','Invalid LAN API response. Open the URL printed by the host server.']
};
export function lanError(code,lang='zh'){return messages[code][lang==='en'?1:0];}
export async function requestLan(path,{method='GET',data,session,lang='zh',base=globalThis.location?.origin,fetcher=globalThis.fetch,timeoutMs=4000}={}){
 const url=new URL(path,base);
 if(!['http:','https:'].includes(url.protocol)||url.hostname==='github.io'||url.hostname.endsWith('.github.io'))throw Error(lanError('static',lang));
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const headers={};if(data!==undefined)headers['Content-Type']='application/json';if(session)headers.Authorization='Bearer '+session.token;
  let response;
  try{response=await fetcher(url.href,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',signal:controller.signal});}
  catch(error){throw Error(lanError(error.name==='AbortError'?'timeout':'network',lang));}
  const raw=await response.text();
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error(lanError('static',lang));
  let result;try{result=JSON.parse(raw);}catch{throw Error(lanError('response',lang));}
  if(!response.ok)throw Object.assign(Error(result.error||`HTTP ${response.status}`),{status:response.status});
  return result;
 }catch(error){if(error.name==='AbortError')throw Error(lanError('timeout',lang));throw error;}
 finally{clearTimeout(timer);}
}
