import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply = (status: number, body: unknown) => Response.json(body,{status,headers});
const identifier = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9-]{20,80}$/.test(value);

// Solo el servidor conoce la clave receptora. Cada llamada comprueba Auth y el rol activo.
Deno.serve(async request => {
  if(request.method==='OPTIONS') return new Response(null,{headers});
  if(request.method!=='POST') return reply(405,{error:'Método no permitido.'});
  try {
    const auth = request.headers.get('Authorization') || '';
    if(!auth.startsWith('Bearer ')) return reply(401,{error:'Inicia sesión en el CRM.'});
    const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data: identity,error: authError} = await db.auth.getUser(auth.slice(7));
    if(authError || !identity.user) return reply(401,{error:'La sesión ha caducado. Vuelve a ingresar.'});
    const {data: profile,error: profileError} = await db.from('perfiles').select('rol,activo').eq('id',identity.user.id).single();
    if(profileError || !profile?.activo || !['admin','recepcion'].includes(profile.rol)) return reply(403,{error:'Solo administrador y recepción pueden abrir la bandeja de clientes.'});
    const endpoint = Deno.env.get('MENSAJERIA_SHEETS_URL') || '';
    const key = Deno.env.get('MENSAJERIA_RECEIVER_KEY') || '';
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint) || !key) return reply(503,{error:'La conexión interna de mensajería no está configurada.'});
    const raw = await request.text();
    if(raw.length>60000) return reply(413,{error:'Solicitud demasiado grande.'});
    const body = JSON.parse(raw);
    let google: Response;
    if(body.action==='list') {
      if(!Number.isSafeInteger(body.after) || body.after<1) return reply(400,{error:'Secuencia inválida.'});
      const url=new URL(endpoint);
      url.searchParams.set('role','receiver');url.searchParams.set('key',key);url.searchParams.set('after',String(body.after));
      google=await fetch(url,{signal:AbortSignal.timeout(22000)});
    } else {
      let payload;
      if(body.action==='send') {
        if(!identifier(body.owner)||!identifier(body.id)||typeof body.name!=='string'||!body.name.trim()||body.name.length>60||typeof body.text!=='string'||!body.text.trim()||body.text.length>2000) return reply(400,{error:'Mensaje inválido.'});
        payload={id:body.id,owner:body.owner,name:body.name,text:body.text};
      } else if(body.action==='presence') {
        if(!Array.isArray(body.states)||body.states.length>100||body.states.some((state: Record<string,unknown>)=>!identifier(state.owner)||!Number.isSafeInteger(state.received)||!Number.isSafeInteger(state.read)||Number(state.read)<1||Number(state.received)<Number(state.read))) return reply(400,{error:'Estado inválido.'});
        payload={action:'presence',states:body.states.map((state: Record<string,unknown>)=>({owner:state.owner,received:state.received,read:state.read,typing:state.typing===true}))};
      } else return reply(400,{error:'Acción inválida.'});
      google=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({...payload,role:'receiver',key}),signal:AbortSignal.timeout(22000)});
    }
    if(!google.ok) return reply(502,{error:'Google no pudo atender la solicitud. Se volverá a intentar.'});
    const data=await google.json();
    if(!data.ok) return reply(400,{error:typeof data.error==='string'?data.error:'No se pudo completar la operación.'});
    if(body.action==='list') {
      if(data.apiVersion<3||!Array.isArray(data.messages)) return reply(502,{error:'Actualiza Apps Script a la versión 3 compatible.'});
      const contacts=new Map<string,{owner:string,nombre_app:string}>();
      for(const message of data.messages) {
        if(identifier(message.owner)&&typeof message.name==='string'&&message.name.trim()&&message.name.length<=60 && message.direction==='android') contacts.set(message.owner,{owner:message.owner,nombre_app:message.name.trim()});
      }
      if(contacts.size) {
        const {error}=await db.from('mensajeria_contactos').upsert([...contacts.values()],{onConflict:'owner'});
        if(error) return reply(503,{error:'No se pudieron guardar los contactos de mensajería. Comprueba la migración 0014.'});
      }
      // Proyección explícita: ni credenciales de Google ni datos privados de las fichas.
      const {data: links,error}=await db.from('mensajeria_contactos').select('owner,nombre_app,cliente_id,vinculado_en').order('creado_en').limit(10000);
      if(error) return reply(503,{error:'No se pudieron cargar las vinculaciones. Comprueba la migración 0014.'});
      return reply(200,{ok:true,apiVersion:data.apiVersion,messages:data.messages,states:data.states,cursor:data.cursor,hasMore:data.hasMore,serverTime:data.serverTime,contacts:links});
    }
    return reply(200,{ok:true,id:data.id});
  } catch { return reply(503,{error:'No se pudo conectar con la mensajería. Se volverá a intentar.'}); }
});
