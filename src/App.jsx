import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Events from './pages/Events.jsx';
import Detection from './pages/Detection.jsx';
import Alerts from './pages/Alerts.jsx';
import Simulation from './pages/Simulation.jsx';
import CryptoLab from './pages/CryptoLab.jsx';
import Reports from './pages/Reports.jsx';
import About from './pages/About.jsx';
import { DataProvider } from './store.jsx';

export default function App() {
  return (
    <DataProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="events" element={<Events />} />
          <Route path="detection" element={<Detection />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="simulation" element={<Simulation />} />
          <Route path="crypto-lab" element={<CryptoLab />} />
          <Route path="reports" element={<Reports />} />
          <Route path="about" element={<About />} />
          <Route
            path="*"
            element={
              <div className="card">
                <h2>Page not found</h2>
                <p className="muted">This page does not exist in the CloudShield console.</p>
              </div>
            }
          />
        </Route>
      </Routes>
    </DataProvider>
  );
}
