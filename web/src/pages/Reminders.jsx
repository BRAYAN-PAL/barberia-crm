import { useAuth } from '../context/AuthContext.jsx';
import SheetsReminders from '../components/SheetsReminders.jsx';

export default function Reminders() {
  const {profile} = useAuth();
  const allowed = profile?.activo && ['admin', 'recepcion'].includes(profile.rol);
  return allowed ? <SheetsReminders key={profile.id}/>
    : <div className="card"><h1 className="text-title-lg">Recordatorios</h1><p className="mt-2 text-on-surface-variant">El administrador y recepción gestionan los mensajes de clientes.</p></div>;
}
