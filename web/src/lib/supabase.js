import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

// Si faltan las variables, la app muestra una pantalla de ayuda en vez de romperse.
export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null;

export const businessName = import.meta.env.VITE_BUSINESS_NAME || 'Mi Barbería';
