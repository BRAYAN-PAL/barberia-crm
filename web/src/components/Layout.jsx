import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, CalendarDays, Users, Scissors, Banknote,
  Settings, LogOut, MoreHorizontal, ClipboardList, Palette,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { businessName, supabase } from '../lib/supabase.js';

export const NAV = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/servicios', label: 'Servicios', icon: Scissors },
  { to: '/ventas', label: 'Ventas y caja', icon: Banknote },
  { to: '/apariencia', label: 'Apariencia', icon: Palette },
  { to: '/configuracion', label: 'Configuración', icon: Settings, roles: ['admin'] },
  { to: '/auditoria', label: 'Auditoría', icon: ClipboardList, roles: ['admin'] },
];

const ROLE_LABEL = { admin: 'Administrador', barbero: 'Barbero', recepcion: 'Recepción' };

// Accesos de la barra inferior en móvil
export const MOBILE_NAV = ['/', '/agenda', '/clientes', '/ventas'];

export default function Layout() {
  const { profile, session, signOut } = useAuth();
  const { pathname } = useLocation();
  const [brandName, setBrandName] = useState(() => localStorage.getItem('barberia-business-name') || businessName);
  useEffect(() => {
    let alive = true;
    supabase.from('configuracion_negocio').select('nombre').eq('id', 1).maybeSingle().then(({ data }) => {
      if (alive && data?.nombre) { setBrandName(data.nombre); localStorage.setItem('barberia-business-name', data.nombre); }
    });
    const onUpdate = (event) => { if (event.detail?.nombre) setBrandName(event.detail.nombre); };
    window.addEventListener('business-settings-updated', onUpdate);
    return () => { alive = false; window.removeEventListener('business-settings-updated', onUpdate); };
  }, []);
  const items = NAV.filter((i) => !i.roles || (profile && i.roles.includes(profile.rol)));
  const mobileItems = items.filter((i) => MOBILE_NAV.includes(i.to));
  const displayName = profile?.nombre_completo || session?.user?.email || '';
  const currentPage = NAV.find((item) => item.to === pathname)?.label || 'Más opciones';
  const mainRef = useRef(null);
  useLayoutEffect(() => {
    document.title = `${currentPage} · CRM Barbería`;
    const heading = mainRef.current?.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    } else {
      mainRef.current?.focus();
    }
  }, [pathname, currentPage]);
  const navigation = (entries) => entries.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className="sidebar-link">
      <Icon aria-hidden="true" />{label}
    </NavLink>
  ));

  return (
    <div className="min-h-screen">
      <a href="#contenido-principal" className="skip-link" onClick={(event) => {
        event.preventDefault();
        mainRef.current?.focus();
      }}>Saltar al contenido</a>
      {/* Barra lateral (escritorio) */}
      <aside className="app-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col justify-between bg-background lg:flex">
        <div>
          <div className="flex items-center gap-3 px-6 pb-3 pt-7">
            <Scissors size={25} strokeWidth={1.5} className="brand-mark" aria-hidden="true"/>
            <div className="min-w-0"><p className="brand-wordmark break-words">{brandName}</p><p className="mt-1 text-body-sm text-on-surface-variant">Gestión de la barbería</p></div>
          </div>
          <p className="sidebar-group">El negocio</p>
          <nav aria-label="Navegación principal" className="sidebar-nav">{navigation(items.filter(i=>!i.roles))}</nav>
          {items.some(i=>i.roles)&&<><p className="sidebar-group">Administración</p><nav aria-label="Administración" className="sidebar-nav">{navigation(items.filter(i=>i.roles))}</nav></>}
        </div>
        <div className="m-space-md flex items-center gap-3 border-t border-outline-variant/40 px-2 pt-4">
          <span className="account-avatar" aria-hidden="true">{displayName.slice(0,1).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="truncate text-label-lg">{displayName}</p>
            <p className="text-body-sm text-on-surface-variant">{profile ? ROLE_LABEL[profile.rol] : ''}</p>
          </div>
          <button onClick={signOut} className="icon-target ml-auto rounded-lg text-on-surface-variant hover:bg-surface-container-highest" aria-label="Cerrar sesión">
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <div className="app-content">
        <header className="app-topbar sticky top-0 z-30 flex items-center justify-between gap-3 px-margin-mobile py-3 lg:px-margin">
          <div className="flex min-w-0 items-center gap-2 lg:hidden"><Scissors size={21} className="brand-mark" aria-hidden="true"/><p className="brand-wordmark truncate">{brandName}</p></div>
          <p className="hidden text-body-sm text-on-surface-variant lg:block">El negocio <span className="mx-2 text-outline" aria-hidden="true">/</span><span className="text-on-surface">{currentPage}</span></p>
          <div className="ml-auto flex items-center gap-3">
            <button onClick={signOut} className="icon-target rounded-lg text-on-surface-variant hover:bg-surface-container-high lg:hidden" aria-label="Cerrar sesión">
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main id="contenido-principal" ref={mainRef} tabIndex={-1} className="app-canvas px-margin-mobile pb-28 pt-7 lg:px-margin lg:pb-margin">
          <Outlet />
        </main>
      </div>

      {/* Barra inferior (móvil) */}
      <nav aria-label="Navegación móvil" className="mobile-navigation fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-outline-variant/40 py-2 lg:hidden">
        {mobileItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-3 py-1 text-label-md ${isActive ? 'text-primary' : 'text-on-surface-variant'}`
            }
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label.split(' ')[0]}</span>
          </NavLink>
        ))}
        <NavLink
          to="/mas"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-3 py-1 text-label-md ${isActive ? 'text-primary' : 'text-on-surface-variant'}`
          }
        >
          <MoreHorizontal size={20} aria-hidden="true" />
          <span>Más</span>
        </NavLink>
      </nav>
    </div>
  );
}
