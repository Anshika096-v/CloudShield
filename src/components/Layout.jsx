import { Fragment, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icons.jsx';
import { useData } from '../store.jsx';

const NAV_GROUPS = [
  {
    label: 'Monitor',
    items: [
      { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
      { to: '/events', label: 'Security Events', icon: 'events' },
      { to: '/detection', label: 'Detection Engine', icon: 'shield' },
      { to: '/alerts', label: 'Alert Management', icon: 'bell' },
    ],
  },
  {
    label: 'Operate',
    items: [
      { to: '/simulation', label: 'Simulation Centre', icon: 'flask' },
      { to: '/crypto-lab', label: 'Encryption Lab', icon: 'database' },
      { to: '/reports', label: 'Security Reports', icon: 'chart' },
      { to: '/about', label: 'Project Info', icon: 'info' },
    ],
  },
];

const TITLES = Object.fromEntries(
  NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.to, item.label])),
);

export default function Layout() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [now, setNow] = useState(new Date());
  const { refresh, syncedAt } = useData();

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const current = TITLES[location.pathname] || 'Console';

  return (
    <div className={`app ${menuOpen ? 'menu-open' : ''}`}>
      {menuOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}

      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">
            <Icon name="shield" size={22} />
          </span>
          <span>
            <strong>CloudShield</strong>
            <small>Security Simulation</small>
          </span>
          <button className="icon-btn sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <Icon name="close" size={16} />
          </button>
        </div>

        <nav className="nav">
          {NAV_GROUPS.map((group) => (
            <Fragment key={group.label}>
              <p className="nav-label">{group.label}</p>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </Fragment>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="env-card">
            <span className="dot-live" />
            <div>
              <strong>Simulation environment</strong>
              <small>No live cloud account connected</small>
            </div>
          </div>
          <p className="sidebar-meta">B.Tech CSE · Major Project</p>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={18} />
          </button>
          <div className="crumbs">
            <span className="crumb-root">CloudShield</span>
            <span className="crumb-sep">/</span>
            <span className="crumb-current">{current}</span>
          </div>
          <div className="topbar-right">
            <span className="sim-chip" title="All data is generated locally">
              <span className="dot-live" /> SIMULATED DATA
            </span>
            <span className="clock">
              <Icon name="clock" size={14} />
              {now.toLocaleTimeString('en-GB', { hour12: false })}
            </span>
            <button className="icon-btn" onClick={refresh} title={`Refresh data (last sync ${new Date(syncedAt).toLocaleTimeString('en-GB', { hour12: false })})`}>
              <Icon name="refresh" size={16} />
            </button>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
