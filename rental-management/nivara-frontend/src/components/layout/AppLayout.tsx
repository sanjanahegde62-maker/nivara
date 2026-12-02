import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, PanelLeft, UserRound, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import NotificationBell from '../notifications/NotificationBell';
import AppDropdown from '../ui/AppDropdown';
import { AnimatedBackground } from '../ui/AnimatedBackground';
import { SwitchMode } from '../ui/SwitchMode';
import { NivaraLogo } from '../ui/NivaraLogo';

function pageName(path: string) {
  if (path.startsWith('/profile')) return 'Profile';
  if (path.startsWith('/properties/')) return 'Property details';
  if (path.startsWith('/properties')) return 'Properties';
  if (path.startsWith('/browse-units')) return 'Browse homes';
  if (path.startsWith('/applications')) return 'Applications';
  if (path.startsWith('/leases')) return 'Leases';
  if (path.startsWith('/billing')) return 'Billing';
  if (path.startsWith('/maintenance')) return 'Maintenance';
  if (path.startsWith('/reports')) return 'Reports';
  return 'Dashboard';
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const canAccessRentAndApps = user?.role !== 'MAINTENANCE_STAFF';
  const topTabs = canAccessRentAndApps
    ? [
        { id: 'home', label: 'Home' },
        { id: 'rent', label: 'Rent' },
        { id: 'applications', label: 'Applications' },
      ]
    : [{ id: 'home', label: 'Home' }];

  const activeTopTab = location.pathname.startsWith('/billing')
    ? 'rent'
    : location.pathname.startsWith('/applications')
    ? 'applications'
    : 'home';

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F4EE] text-[#172F3B]">
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-[#172F3B]/30 backdrop-blur-[1px]"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="fixed inset-y-0 left-0 z-50"
            >
              <Sidebar onClose={() => setSidebarOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-[#e5e3dc] bg-white/95 px-4 backdrop-blur-md sm:px-7 dark:border-[#2c313d] dark:bg-[#181b22]/95">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) navigate(-1);
                else navigate('/dashboard');
              }}
              aria-label="Go back"
              title="Back"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e5e3dc] bg-[#F6F4EE]/70 text-[#263f47] transition hover:bg-[#edf0e9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268] dark:border-[#2c313d] dark:bg-[#20242d] dark:text-[#f4f4f6] dark:hover:bg-[#2c313d]"
            >
              <ArrowLeft size={17} />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              aria-expanded={sidebarOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e5e3dc] bg-[#F6F4EE]/70 text-[#263f47] transition hover:bg-[#edf0e9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268] dark:border-[#2c313d] dark:bg-[#20242d] dark:text-[#f4f4f6] dark:hover:bg-[#2c313d]"
            >
              <PanelLeft size={18} />
            </button>
            <Link to="/dashboard" aria-label="Nivara dashboard">
              <NivaraLogo size="sm" />
            </Link>
            <span className="hidden text-[#d4d1c7] sm:inline">/</span>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-[#263f47]">{pageName(location.pathname)}</p>
            </div>
          </div>

          <nav aria-label="Primary quick tabs" className="hidden md:flex flex-row items-center gap-1">
            <AnimatedBackground
              value={activeTopTab}
              className="rounded-lg bg-zinc-100 dark:bg-zinc-800"
              transition={{
                type: 'spring',
                bounce: 0.2,
                duration: 0.3,
              }}
              enableHover
            >
              {topTabs.map((tab) => (
                <button
                  key={tab.id}
                  data-id={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'home') navigate('/dashboard');
                    else if (tab.id === 'rent') navigate('/billing');
                    else if (tab.id === 'applications') navigate('/applications');
                  }}
                  className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors duration-300 ${
                    activeTopTab === tab.id
                      ? 'text-zinc-950 dark:text-zinc-50'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </AnimatedBackground>
          </nav>

          <div className="flex items-center gap-2.5">
            <SwitchMode width={68} height={34} />
            <NotificationBell />
            <div className="relative">
              <AppDropdown<string>
                placement="right"
                showIndicator={false}
                menuClassName="w-56"
                renderTrigger={(_, isOpen) => (
                  <button
                    type="button"
                    aria-label="Account menu"
                    aria-expanded={isOpen}
                    className="flex items-center gap-2.5 rounded-full p-1 transition hover:bg-[#F6F4EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
                  >
                    <span className="hidden text-right sm:block">
                      <span className="block text-xs font-semibold text-[#344e56]">{user?.name}</span>
                      <span className="mt-0.5 block text-[10px] capitalize text-[#84908d]">
                        {user?.role.toLowerCase().replaceAll('_', ' ')}
                      </span>
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#edf0e9] text-xs font-semibold uppercase text-[#607857]">
                      {user?.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}
                    </span>
                  </button>
                )}
                options={[
                  { value: 'profile', label: 'Profile & Account', icon: UserRound, description: 'Personal details & security' },
                  { value: 'dashboard', label: 'Workspace Dashboard', icon: LayoutDashboard },
                  { value: 'logout', label: 'Sign out', icon: LogOut, description: 'End active session' },
                ]}
                onChange={(val) => {
                  if (val === 'profile') navigate('/profile');
                  else if (val === 'dashboard') navigate('/dashboard');
                  else if (val === 'logout') {
                    logout();
                    navigate('/login');
                  }
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
