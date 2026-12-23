import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { NAV, MOBILE_NAV } from '../components/Layout.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function More() {
  const { profile, signOut } = useAuth();
  const items = NAV.filter((i) =>
    !MOBILE_NAV.includes(i.to) && (!i.roles || (profile && i.roles.includes(profile.rol))),
  );
  return (
    <div>
      <h1 className="font-headline-lg text-headline-lg-mobile">Más</h1>
      <ul className="mt-space-lg space-y-2">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="card flex items-center gap-3 !p-4 text-title-md">
              <Icon size={18} className="text-primary" aria-hidden="true" /> {label}
            </Link>
          </li>
        ))}
        <li>
          <button onClick={signOut} className="card flex w-full items-center gap-3 !p-4 text-title-md">
            <LogOut size={18} className="text-primary" aria-hidden="true" /> Cerrar sesión
          </button>
        </li>
      </ul>
    </div>
  );
}
