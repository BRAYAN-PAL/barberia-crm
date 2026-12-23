import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Eye, EyeOff, KeyRound, Scissors, UserRound, UsersRound, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { businessName } from '../lib/supabase.js';

export default function Login() {
  const { session, signIn, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => { document.title = 'Iniciar sesión · CRM Barbería'; }, []);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && session) return <Navigate to="/" replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: err } = await signIn(email.trim(), password);
      if (err) {
        setError('No se pudo entrar. Revisa tu correo o usuario, contraseña y conexión.');
        return;
      }
      navigate('/', { replace: true });
    } catch {
      setError('No se pudo conectar. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <header className="login-brand">
        <span className="login-brand-icon" aria-hidden="true"><Scissors className="brand-mark" /></span>
        <div>
          <span className="brand-wordmark">{businessName}</span>
          <span className="login-brand-caption">Grooming &amp; Management</span>
        </div>
      </header>

      <div className="login-layout">
        <section className="login-story" aria-label="Tu barbería">
          <p className="login-story-title">
            El oficio en tus manos.<br />
            <em>El negocio en orden.</em>
          </p>
          <p className="login-story-copy">
            Más tiempo para cada cliente. Gestiona la agenda, el equipo y la caja desde un solo lugar.
          </p>
          <ul className="login-tools">
            <li><CalendarDays aria-hidden="true" /><strong>Agenda</strong><span>Cada cita con su barbero.</span></li>
            <li><Wallet aria-hidden="true" /><strong>Caja</strong><span>Cobros y gastos del día.</span></li>
            <li><UsersRound aria-hidden="true" /><strong>Equipo</strong><span>Un acceso para cada persona.</span></li>
          </ul>
        </section>

        <section className="login-panel" aria-labelledby="login-title">
          <h1 id="login-title">Iniciar sesión</h1>
          <p className="login-instructions">Entra con la cuenta que te dio el administrador.</p>

          <form onSubmit={onSubmit} className="login-form" aria-busy={busy}>
            <div className="login-field">
              <label htmlFor="login-username">Correo o usuario</label>
              <div className="login-input-wrap">
                <UserRound aria-hidden="true" />
                <input id="login-username" name="username" className="input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Contraseña</label>
              <div className="login-input-wrap login-password">
                <KeyRound aria-hidden="true" />
                <input id="login-password" name="password" className="input" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="login-password-toggle" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-error-container/40 px-3 py-2 text-body-md text-on-error-container">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary login-submit" disabled={busy}>
              {busy ? 'Entrando…' : 'Entrar'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>

          <details className="login-help">
            <summary>Soporte para el equipo</summary>
            <p>Si olvidaste tu contraseña o necesitas acceso, contacta al administrador de tu barbería.</p>
          </details>
        </section>
      </div>
      <footer className="login-footer">
        <p>CRM Barbero</p>
        <p>Gestión de citas, equipo y caja</p>
      </footer>
    </main>
  );
}
