import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Building2,
  ChevronDown,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserRound,
  Wrench,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../context/AuthContext';
import type { Role } from '../../types/api';
import AppDropdown, { type DropdownOption } from '../ui/AppDropdown';
import { NivaraLogo } from '../ui/NivaraLogo';

interface SidebarProps {
  onClose?: () => void;
}

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const PRIMARY_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'OWNER', 'MANAGER', 'TENANT', 'MAINTENANCE_STAFF'] },
  { label: 'Profile & Account', to: '/profile', icon: UserRound, roles: ['ADMIN', 'OWNER', 'MANAGER', 'TENANT', 'MAINTENANCE_STAFF'] },
];

const WORKSPACE_ITEMS: NavItem[] = [
  { label: 'Properties', to: '/properties', icon: Building2, roles: ['OWNER', 'MANAGER'] },
  { label: 'Leases', to: '/leases', icon: FileText, roles: ['OWNER', 'MANAGER', 'TENANT'] },
  { label: 'Browse units', to: '/browse-units', icon: Search, roles: ['TENANT'] },
  { label: 'Applications', to: '/applications', icon: Home, roles: ['OWNER', 'MANAGER', 'TENANT'] },
  { label: 'Rent & Payments', to: '/billing', icon: CreditCard, roles: ['OWNER', 'MANAGER', 'TENANT'] },
  { label: 'Maintenance', to: '/maintenance', icon: Wrench, roles: ['OWNER', 'MANAGER', 'TENANT', 'MAINTENANCE_STAFF'] },
  { label: 'Reports', to: '/reports', icon: BarChart3, roles: ['OWNER', 'MANAGER', 'TENANT', 'MAINTENANCE_STAFF'] },
];

const ALL_ROLE_OPTIONS: DropdownOption<Role>[] = [
  { value: 'ADMIN', label: 'Admin', icon: ShieldCheck, description: 'Platform approvals & governance' },
  { value: 'OWNER', label: 'Owner', icon: Building2, description: 'Manage portfolio & finances' },
  { value: 'MANAGER', label: 'Manager', icon: ShieldCheck, description: 'Manage assigned properties' },
  { value: 'TENANT', label: 'Tenant', icon: User, description: 'Pay rent & file requests' },
  { value: 'MAINTENANCE_STAFF', label: 'Maintenance Staff', icon: Wrench, description: 'Handle assigned work orders' },
];

export default function Sidebar({ onClose }: SidebarProps) {
  const { user, logout, switchRole } = useAuth();
  const navigate = useNavigate();
  const [menuExpanded, setMenuExpanded] = useState(true);

  const visiblePrimary = PRIMARY_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const visibleWorkspace = WORKSPACE_ITEMS.filter((item) => user && item.roles.includes(user.role));

  function handleLogout() {
    logout();
    onClose?.();
    navigate('/login');
  }

  async function handleRoleChange(role: Role) {
    if (!user || role === user.role) return;
    try {
      await switchRole(role);
      navigate('/dashboard');
      onClose?.();
    } catch (err) {
      console.error('Failed to switch workspace role', err);
    }
  }

  const userAssignedRoles: Role[] = user?.roles?.length ? user.roles : user?.role ? [user.role] : [];
  const roleOptions: DropdownOption<Role>[] = ALL_ROLE_OPTIONS.filter((opt) =>
    userAssignedRoles.includes(opt.value)
  );

  return (
    <aside className="flex h-full w-[264px] flex-col border-r border-[#e5e3dc] bg-white shadow-xl">
      {/* Top brand + collapse button */}
      <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-[#e8e6df] px-4">
        <Link to="/dashboard" onClick={onClose} aria-label="Nivara dashboard">
          <NivaraLogo size="md" />
        </Link>

        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse sidebar"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6f73] transition hover:bg-[#F6F4EE] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
        >
          <PanelLeftClose size={18} />
        </button>
      </div>

      {/* Scrollable navigation */}
      <nav data-lenis-prevent aria-label="Application navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {visiblePrimary.map(({ label, to, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={onClose}
                className={({ isActive }) =>
                  clsx(
                    'flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]',
                    isActive
                      ? 'bg-[#172F3B] text-white'
                      : 'text-[#52666b] hover:bg-[#F6F4EE] hover:text-[#172F3B]'
                  )
                }
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="mt-5">
          <p className="mb-2 px-3 text-xs font-semibold tracking-tight text-[#172F3B]">Explore</p>

          <button
            type="button"
            onClick={() => setMenuExpanded((prev) => !prev)}
            aria-expanded={menuExpanded}
            className="flex w-full items-center justify-between rounded-lg border border-[#e5e3dc] bg-[#F6F4EE]/70 px-3 py-2 text-[13px] font-semibold text-[#172F3B] transition hover:bg-[#edf0e9]"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles size={16} className="text-[#708268]" />
              <span>Workspace</span>
            </span>
            <ChevronDown
              size={15}
              className={clsx('text-[#5f6f73] transition-transform duration-200', menuExpanded && 'rotate-180')}
            />
          </button>

          <AnimatePresence initial={false}>
            {menuExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <ul className="mt-2 ml-4 space-y-1 border-l border-[#e5e3dc] pl-3">
                  {visibleWorkspace.map(({ label, to, icon: Icon }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        onClick={onClose}
                        className={({ isActive }) =>
                          clsx(
                            'flex min-h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]',
                            isActive
                              ? 'bg-[#172F3B] text-white'
                              : 'text-[#5f6f73] hover:bg-[#F6F4EE] hover:text-[#172F3B]'
                          )
                        }
                      >
                        <Icon size={15} strokeWidth={1.8} />
                        <span>{label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {roleOptions.length > 1 && user && (
          <div className="mt-6 border-t border-[#eeece6] px-2 pt-4">
            <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[.14em] text-[#84908d]">
              Switch role
            </label>
            <AppDropdown<Role>
              size="sm"
              value={user.role}
              options={roleOptions}
              onChange={(role) => void handleRoleChange(role)}
              placement="left"
              menuClassName="w-[236px]"
            />
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className="border-t border-[#e8e6df] p-3">
        {user && (
          <div className="mb-2 flex items-center gap-2.5 px-2 py-1.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e8ede4] text-xs font-semibold uppercase text-[#536b4c]"
              aria-hidden="true"
            >
              {user.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join('')}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#263f47]">{user.name}</p>
              <p className="truncate text-[10px] capitalize text-[#84908d]">
                {user.role.toLowerCase().replaceAll('_', ' ')}
              </p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium text-[#9d493d] transition-colors hover:bg-[#fbf3f1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
        >
          <LogOut size={16} strokeWidth={1.8} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
