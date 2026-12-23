import { supabase } from './supabase.js';

// Las claves y la URL de Google permanecen en el servidor.
export async function chatRequest(body, signal) {
  const {data,error} = await supabase.functions.invoke('mensajeria-equipo',{body,signal});
  if(error) {
    let details;
    try { details = await error.context?.json(); } catch { /* Sin respuesta JSON. */ }
    throw new Error(details?.error || 'No se pudo conectar con la mensajería. Revisa tu sesión y la conexión.');
  }
  if(!data?.ok) throw new Error('La mensajería devolvió una respuesta inválida.');
  return data;
}
