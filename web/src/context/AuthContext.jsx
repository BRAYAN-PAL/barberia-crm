import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [loading, setLoading] = useState(true);
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (userId) => {
    const request = ++profileRequest.current;
    setProfile(null);
    setProfileError('');
    const { data, error } = await supabase.from('perfiles').select('*').eq('id', userId).maybeSingle();
    if (request !== profileRequest.current) return false;
    if (error) {
      console.error('No se pudo cargar el perfil:', error.message);
      setProfileError('No se pudo cargar tu perfil. Comprueba tu conexión y vuelve a intentarlo.');
    } else if (!data) {
      setProfileError('Tu usuario no tiene un perfil activo en el CRM. Contacta al administrador.');
    } else {
      setProfile(data);
    }
    return true;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }
    let alive = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (error) setProfileError('No se pudo comprobar la sesión.');
      setSession(data.session);
      const current = data.session ? await loadProfile(data.session.user.id) : true;
      if (alive && current) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      profileRequest.current += 1;
      setSession(next);
      setProfile(null);
      setProfileError('');
      if (next) {
        setLoading(true);
        // Evita iniciar otra llamada a Supabase dentro del callback de Auth.
        setTimeout(async () => {
          if (!alive) return;
          const current = await loadProfile(next.user.id);
          if (alive && current) setLoading(false);
        }, 0);
      } else setLoading(false);
    });
    return () => { alive = false; profileRequest.current += 1; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const reloadProfile = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    const current = await loadProfile(session.user.id);
    if (current) setLoading(false);
  }, [loadProfile, session]);

  const signIn = async (identifier, password) => {
    const value = identifier.trim();
    if (value.includes('@')) return supabase.auth.signInWithPassword({ email: value, password });
    const { data, error } = await supabase.functions.invoke('login-equipo', {
      body: { usuario: value.toLowerCase(), password },
    });
    if (error || !data?.session?.access_token || !data?.session?.refresh_token) {
      return { error: error || new Error('Acceso no disponible') };
    }
    return supabase.auth.setSession(data.session);
  };
  const signOut = () => supabase.auth.signOut();

  return (
    <AuthContext.Provider value={{ session, profile, profileError, loading, reloadProfile, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
