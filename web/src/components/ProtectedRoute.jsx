import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ roles }) {
  const { session, profile, profileError, loading, reloadProfile, signOut } = useAuth();

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-on-surface-variant">Cargando…</div>;
  }
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <p role="alert" className="text-on-surface-variant">
            {profileError || 'No se pudo verificar tu perfil. No puedes continuar hasta que se cargue correctamente.'}
          </p>
          {profileError && <button className="btn-primary" onClick={reloadProfile}>Reintentar</button>}
          <button className="btn-ghost" onClick={signOut}>Cerrar sesión</button>
        </div>
      </div>
    );
  }
  if (profile && !profile.activo) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <p className="max-w-sm text-on-surface-variant">
          Tu usuario está desactivado. Pide al administrador que lo vuelva a activar.
        </p>
      </div>
    );
  }
  if (roles && !roles.includes(profile.rol)) return <Navigate to="/" replace />;
  return <Outlet />;
}
