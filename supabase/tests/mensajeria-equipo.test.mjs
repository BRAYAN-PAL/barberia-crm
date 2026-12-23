import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {transformSync} from '../../web/node_modules/esbuild/lib/main.js';

const source=readFileSync(new URL('../functions/mensajeria-equipo/index.ts',import.meta.url),'utf8').replace(/^import .*;\s*/, '');
const code=transformSync(source,{loader:'ts',target:'es2022'}).code;
function setup({role='admin',active=true,valid=true}={}){
  let handler;const requests=[];
  const db={auth:{getUser:async()=>({data:{user:valid?{id:'test-user'}:null},error:valid?null:Error('invalid')})},from:table=>({
    select(){return this;},eq(){return this;},order(){return this;},
    single:async()=>({data:{rol:role,activo:active},error:null}),
    upsert:async()=>({error:null}),limit:async()=>({data:[{owner:'11111111-2222-4333-8444-555555555555',cliente_id:null,nombre_app:'Carlos'}],error:null}),
  })};
  vm.runInNewContext(code,{createClient:()=>db,Deno:{serve:fn=>{handler=fn;},env:{get:key=>({SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'private-service',MENSAJERIA_SHEETS_URL:'https://script.google.com/macros/s/example/exec',MENSAJERIA_RECEIVER_KEY:'private-receiver'})[key]}},Response,URL,AbortSignal,Map,JSON,Number,
    fetch:async(url,options)=>{requests.push({url:String(url),options});return Response.json({ok:true,apiVersion:3,messages:[],states:{},cursor:1,hasMore:false,serverTime:Date.now()});},
  });
  return {requests,call:(body,auth='Bearer test-token')=>handler(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:auth}:{})},body:JSON.stringify(body)}))};
}
test('sin sesión y con token inválido se rechaza antes de contactar Google',async()=>{
  const guest=setup();assert.equal((await guest.call({action:'list',after:1},'')).status,401);assert.equal(guest.requests.length,0);
  const invalid=setup({valid:false});assert.equal((await invalid.call({action:'list',after:1})).status,401);assert.equal(invalid.requests.length,0);
});
test('barbero e inactivos no acceden aunque envíen rol admin en el cuerpo',async()=>{
  for(const options of [{role:'barbero'},{active:false}]){
    const ctx=setup(options);assert.equal((await ctx.call({action:'list',after:1,rol:'admin'})).status,403);assert.equal(ctx.requests.length,0);
  }
});
test('admin y recepción leen por el servidor sin recibir las credenciales',async()=>{
  for(const role of ['admin','recepcion']){
    const ctx=setup({role}),response=await ctx.call({action:'list',after:1});assert.equal(response.status,200);
    const text=await response.text();assert.doesNotMatch(text,/private-service|private-receiver|script.google.com/);assert.equal(ctx.requests.length,1);
    assert.match(ctx.requests[0].url,/role=receiver/);assert.equal(JSON.parse(text).contacts[0].nombre_app,'Carlos');
  }
});
test('rechaza confirmaciones y textos inválidos antes de escribir',async()=>{
  const ctx=setup();
  assert.equal((await ctx.call({action:'presence',states:[{owner:'11111111-2222-4333-8444-555555555555',received:1,read:2}]})).status,400);
  assert.equal((await ctx.call({action:'send',owner:'11111111-2222-4333-8444-555555555555',id:'11111111-2222-4333-8444-555555555555',name:'Carlos',text:'x'.repeat(2001)})).status,400);
  assert.equal(ctx.requests.length,0);
});
