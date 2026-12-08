import { Navigate, Route, Routes } from 'react-router-dom';
import { Home } from './pages/Home';
import { HealthStatus } from './pages/HealthStatus';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/dev/health" element={<HealthStatus />} />
      <Route path="/health" element={<HealthStatus />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
