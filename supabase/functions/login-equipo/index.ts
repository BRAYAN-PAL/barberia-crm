import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
const invalid = () => reply(400, { error: 'Correo, usuario o contraseña incorrectos.' });

// Endpoint público de login: la contraseña siempre la verifica Supabase Auth.
// Nunca devolver el correo obtenido por el cliente administrativo ni registrar credenciales.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply(405, { error: 'Método no permitido.' });
  try {
    const { usuario, password, captchaToken } = await req.json();
    if (typeof usuario !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,47}$/.test(usuario)
      || typeof password !== 'string' || !password || password.length > 4096) return invalid();
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: perfil, error: perfilError } = await admin.from('perfiles')
      .select('id').eq('usuario', usuario).eq('activo', true).maybeSingle();
    if (perfilError) return reply(503, { error: 'Acceso no disponible.' });
    if (!perfil) return invalid();
    const { data, error } = await admin.auth.admin.getUserById(perfil.id);
    if (error || !data.user?.email) return invalid();
    const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const result = await auth.auth.signInWithPassword({
      email: data.user.email, password,
      options: { captchaToken: typeof captchaToken === 'string' ? captchaToken : undefined },
    });
    if (result.error || !result.data.session) return invalid();
    return reply(200, { session: {
      access_token: result.data.session.access_token,
      refresh_token: result.data.session.refresh_token,
    } });
  } catch {
    return reply(400, { error: 'No se pudo iniciar sesión.' });
  }
});
