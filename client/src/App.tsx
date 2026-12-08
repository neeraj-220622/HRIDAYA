import { Navigate, Route, Routes } from 'react-router-dom';
import { Home } from './pages/Home';
import { HealthStatus } from './pages/HealthStatus';
import { Register } from './pages/Register';
import { Login } from './pages/Login';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dev/health" element={<HealthStatus />} />
      <Route path="/health" element={<HealthStatus />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
