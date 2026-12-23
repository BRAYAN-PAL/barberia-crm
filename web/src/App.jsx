import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Clients from './pages/Clients.jsx';
import Servicios from './pages/Servicios.jsx';
import Agenda from './pages/Agenda.jsx';
import More from './pages/More.jsx';
import Appearance from './pages/Appearance.jsx';
import SetupNeeded from './pages/SetupNeeded.jsx';
import Sales from './pages/Sales.jsx';
import Settings from './pages/Settings.jsx';
import Audit from './pages/Audit.jsx';
import { isSupabaseConfigured } from './lib/supabase.js';

export default function App() {
  if (!isSupabaseConfigured) return <SetupNeeded />;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="reportes" element={<Navigate to="/" replace />} />
          <Route path="clientes" element={<Clients />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="servicios" element={<Servicios />} />
          <Route path="ventas" element={<Sales />} />
          <Route path="apariencia" element={<Appearance />} />
          <Route path="mas" element={<More />} />
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="configuracion" element={<Settings />} />
            <Route path="auditoria" element={<Audit />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
