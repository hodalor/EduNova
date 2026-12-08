import { Suspense, useState, type ReactNode } from 'react';
import {
  BookOpen,
  BriefcaseBusiness,
  Building2,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileBarChart2,
  GraduationCap,
  Layers3,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users2,
  Bell,
  ChevronDown,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

import { eduovaApi } from '../../api/eduovaApi';

import { cn } from '../../lib/cn';
import {
  isDaycareInstitution,
  isTertiaryInstitution,
  supportsAcademics,
  supportsAnalytics,
  supportsBasicAttendance,
  supportsFinance,
} from '../../lib/institution';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import type { InstitutionSummary, UserRole } from '../../types/auth';
import Avatar from '../ui/Avatar';
import Badge from '../ui/Badge';
import Dropdown from '../ui/Dropdown';
import PageLoader from '../ui/PageLoader';

type NavItem = {
  name: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
  permissions?: string[];
  visible?: (institution: InstitutionSummary | null) => boolean;
  children?: NavItem[];
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const supportsAttendance = (institution: InstitutionSummary | null) =>
  isDaycareInstitution(institution) || supportsBasicAttendance(institution);

const institutionNavGroups: NavGroup[] = [
  {
    label: 'Core',
    items: [
      { name: 'Overview', to: '/', icon: LayoutDashboard },
      {
        name: 'Students',
        to: '/students',
        icon: GraduationCap,
        roles: ['institution_admin', 'teacher', 'librarian'],
        permissions: ['academics:read'],
      },
      {
        name: 'Student Bin',
        to: '/students/bin',
        icon: Trash2,
        roles: ['institution_admin'],
      },
      {
        name: 'Staff Access',
        to: '/staff/users',
        icon: Users2,
        roles: ['institution_admin'],
      },
    ],
  },
  {
    label: 'Setup',
    items: [
      {
        name: 'Academic Setup',
        to: '/academics/structure',
        icon: Layers3,
        roles: ['institution_admin'],
        visible: supportsAcademics,
      },
      {
        name: 'Tertiary Setup',
        to: '/tertiary',
        icon: Building2,
        roles: ['institution_admin'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'Intakes',
        to: '/academics/intakes',
        icon: Layers3,
        roles: ['institution_admin'],
        visible: isTertiaryInstitution,
      },
    ],
  },
  {
    label: 'Admission',
    items: [
      {
        name: 'New Applications',
        to: '/admissions/applications',
        icon: ClipboardList,
        roles: ['institution_admin'],
        permissions: ['admissions:read', 'admissions:*'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'Application Form',
        to: '/apply',
        icon: FileBarChart2,
        roles: ['institution_admin'],
        visible: isTertiaryInstitution,
      },
    ],
  },
  {
    label: 'Workflows',
    items: [
      {
        name: 'Results',
        to: '/academics/results',
        icon: BookOpen,
        roles: ['institution_admin', 'teacher', 'principal_lecturer'],
        permissions: ['academics:write'],
        visible: supportsAcademics,
      },
      {
        name: 'Course Registration',
        to: '/tertiary/course-registration',
        icon: Layers3,
        roles: ['institution_admin', 'teacher'],
        permissions: ['academics:write'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'Attendance',
        to: '/attendance/taking',
        icon: ClipboardCheck,
        roles: ['institution_admin', 'teacher'],
        permissions: ['attendance:write'],
        visible: supportsAttendance,
      },
      {
        name: 'Finance',
        to: '/finance',
        icon: CreditCard,
        roles: ['institution_admin', 'accountant', 'teacher'],
        permissions: ['finance:read', 'finance_approve_director', 'finance_approve_accountant'],
        visible: supportsFinance,
      },
    ],
  },
  {
    label: 'E-Learning',
    items: [
      {
        name: 'E-Library',
        to: '/learning/library',
        icon: BookOpen,
        roles: ['institution_admin', 'teacher', 'student'],
        permissions: ['academics:read'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'Assessments',
        to: '/learning/assessments',
        icon: ClipboardCheck,
        roles: ['institution_admin', 'teacher', 'student'],
        permissions: ['academics:read'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'Results',
        to: '/academics/results',
        icon: FileBarChart2,
        roles: ['student'],
        permissions: ['academics:read'],
        visible: isTertiaryInstitution,
      },
    ],
  },
  {
    label: 'Communication',
    items: [
      {
        name: 'Communication',
        to: '/communication/notices',
        icon: Bell,
        children: [
          {
            name: 'In-app Notices',
            to: '/communication/notices',
            icon: Bell,
            roles: ['institution_admin', 'teacher', 'student'],
          },
          {
            name: 'SMS and Email',
            to: '/communication/messages',
            icon: Bell,
            roles: ['institution_admin'],
          },
        ],
      },
    ],
  },
  {
    label: 'Exams',
    items: [
      {
        name: 'Exams',
        to: '/exams/window',
        icon: ClipboardCheck,
        children: [
          {
            name: 'Exam window',
            to: '/exams/window',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'teacher', 'principal_lecturer'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Approve results',
            to: '/exams/approval',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'principal_lecturer'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Exam timetable',
            to: '/exams/timetable',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'teacher', 'principal_lecturer', 'student'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Lecture timetable',
            to: '/exams/lectures',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'teacher', 'principal_lecturer', 'student'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Exam docket',
            to: '/exams/docket',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'student'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Confirmation slip',
            to: '/exams/confirmation',
            icon: ClipboardCheck,
            roles: ['institution_admin', 'student', 'accountant'],
            visible: isTertiaryInstitution,
          },
          {
            name: 'Transcript requests',
            to: '/exams/transcripts',
            icon: GraduationCap,
            roles: ['institution_admin', 'principal_lecturer'],
            visible: isTertiaryInstitution,
          },
        ],
      },
    ],
  },
  {
    label: 'Student',
    items: [
      {
        name: 'My Academics',
        to: '/student/academics',
        icon: BookOpen,
        roles: ['student'],
        visible: supportsAcademics,
      },
      {
        name: 'Course Registration',
        to: '/student/course-registration',
        icon: Layers3,
        roles: ['student'],
        visible: isTertiaryInstitution,
      },
      {
        name: 'My Attendance',
        to: '/student/attendance',
        icon: ClipboardCheck,
        roles: ['student'],
      },
      {
        name: 'My Finance',
        to: '/student/finance',
        icon: CreditCard,
        roles: ['student'],
      },
      {
        name: 'Transcript',
        to: '/student/transcript',
        icon: GraduationCap,
        roles: ['student'],
        visible: isTertiaryInstitution,
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        name: 'Analytics',
        to: '/analytics/finance',
        icon: FileBarChart2,
        roles: ['institution_admin', 'accountant', 'teacher'],
        permissions: ['analytics:read'],
        visible: supportsAnalytics,
      },
      {
        name: 'Settings',
        to: '/settings',
        icon: Settings,
        roles: ['institution_admin'],
      },
    ],
  },
];

const superAdminNavGroups = [
  { label: 'Control Plane', items: [{ name: 'Overview', to: '/super-admin', icon: ShieldCheck }] },
  { label: 'Platform Users', items: [{ name: 'Users', to: '/super-admin/users', icon: Users2 }] },
  { label: 'Analytics', items: [{ name: 'Platform KPIs', to: '/super-admin/analytics', icon: FileBarChart2 }] },
  { label: 'Audit', items: [{ name: 'Audit Trail', to: '/super-admin/audit-logs', icon: BriefcaseBusiness }] },
];

const itemIsVisible = (
  item: NavItem,
  role: UserRole | null,
  institution: InstitutionSummary | null,
  permissions: string[]
) => {
  const matchesRole =
    role === 'super_admin' || !item.roles?.length || (role ? item.roles.includes(role) : false);
  const matchesPermission =
    !item.permissions?.length ||
    item.permissions.some(
      (permission) => permissions.includes(permission) || permissions.includes('*:*')
    );
  const visible = item.visible ? item.visible(institution) : true;
  return matchesRole && matchesPermission && visible;
};

const filterNavItems = (
  items: NavItem[],
  role: UserRole | null,
  institution: InstitutionSummary | null,
  permissions: string[]
): NavItem[] =>
  items.flatMap((item) => {
    if (item.children?.length) {
      const children = filterNavItems(item.children, role, institution, permissions);
      return children.length ? [{ ...item, children }] : [];
    }
    return itemIsVisible(item, role, institution, permissions) ? [item] : [];
  });

const buildNavGroups = (
  role: UserRole | null,
  institution: InstitutionSummary | null,
  tenantContext: InstitutionSummary | null,
  permissions: string[]
): NavGroup[] => {
  const activeInstitution = tenantContext || institution;

  if (role === 'super_admin') {
    const tenantGroups = institutionNavGroups
      .map((group) => ({
        ...group,
        items: filterNavItems(group.items, role, activeInstitution, permissions),
      }))
      .filter((group) => group.items.length > 0);

    return [
      ...superAdminNavGroups,
      { label: 'School Workspaces', items: [{ name: 'School Menus', to: '/', icon: LayoutDashboard }] },
      ...tenantGroups,
    ];
  }

  return institutionNavGroups
    .map((group) => ({
      ...group,
      items: filterNavItems(group.items, role, activeInstitution, permissions),
    }))
    .filter((group) => group.items.length > 0);
};

export const Sidebar = () => {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const role = useAuthStore((state) => state.role);
  const institution = useAuthStore((state) => state.institution);
  const tenantContext = useAuthStore((state) => state.tenantContext);
  const permissions = useAuthStore((state) => state.permissions);
  const groups = buildNavGroups(role, institution, tenantContext, permissions);
  const location = useLocation();
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

  return (
    <aside
      className={cn(
        'hidden h-screen border-r border-slate-800/10 bg-brand-navy text-white lg:flex lg:flex-col lg:overflow-hidden',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className="shrink-0 border-b border-white/10 px-4 py-5">
        <div className={cn('flex items-center gap-3', collapsed ? 'justify-center' : '')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/10">
            <span className="h-5 w-5 rounded-lg bg-brand-gold" />
          </span>
          {!collapsed ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.42em] text-brand-gold">
                EDUNOVA
              </p>
            </div>
          ) : null}
        </div>
      </div>
      <div className="scrollbar-hidden flex-1 overflow-y-auto px-2 py-4">
        {groups.map((group) => (
          <div key={group.label} className="mb-4 space-y-0.5">
            {!collapsed ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                {group.label}
              </p>
            ) : null}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (item.children?.length) {
                  const childActive = item.children.some((child) => location.pathname.startsWith(child.to));
                  const open = openMenus[item.name] ?? childActive;
                  return (
                    <div key={item.name}>
                      <button
                        type="button"
                        className={cn(
                          'flex w-full items-center gap-3 rounded-r-2xl px-3 py-2.5 text-left text-sm font-medium text-slate-200 transition hover:bg-white/10',
                          childActive ? 'text-white' : ''
                        )}
                        onClick={() =>
                          setOpenMenus((current) => ({
                            ...current,
                            [item.name]: !(current[item.name] ?? childActive),
                          }))
                        }
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        {!collapsed ? (
                          <>
                            <span className="flex-1">{item.name}</span>
                            <ChevronDown className={cn('h-4 w-4 transition', open ? 'rotate-180' : '')} />
                          </>
                        ) : null}
                      </button>
                      {!collapsed && open
                        ? item.children.map((child) => (
                            <NavLink
                              key={child.to}
                              to={child.to}
                              className={({ isActive }) =>
                                cn(
                                  'ml-8 flex items-center rounded-r-2xl px-3 py-2 text-sm text-slate-300 transition hover:bg-white/10',
                                  isActive ? 'nav-active text-white' : ''
                                )
                              }
                            >
                              {child.name}
                            </NavLink>
                          ))
                        : null}
                    </div>
                  );
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-r-2xl px-3 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10',
                        isActive ? 'nav-active text-white' : ''
                      )
                    }
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {!collapsed ? <span>{item.name}</span> : null}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
};

export const Topbar = () => {
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const institution = useAuthStore((state) => state.institution);
  const tenantContext = useAuthStore((state) => state.tenantContext);
  const logout = useAuthStore((state) => state.logout);
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const notificationBadgeCount = useUiStore((state) => state.notificationBadgeCount);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const activeInstitution = tenantContext || institution || user?.institution || null;
  const { data: financeSettings } = useQuery({
    queryKey: ['finance-settings', 'branding'],
    queryFn: eduovaApi.finance.settings,
    staleTime: 15000,
  });
  const title =
    financeSettings?.branding?.letterhead_name ||
    activeInstitution?.name ||
    'EDUNOVA';

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="app-container flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="hidden rounded-2xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 lg:inline-flex"
            onClick={toggleSidebar}
          >
            {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </button>
          <div>
            <h2 className="text-2xl font-semibold text-brand-navy">{title}</h2>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="relative rounded-2xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brand-gold" />
          </button>
          <Badge variant="info">{notificationBadgeCount} alerts</Badge>
          <Dropdown
            trigger={
              <button type="button" className="flex items-center gap-3 rounded-2xl border border-slate-200 px-3 py-2">
                <Avatar
                  name={[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Admin User'}
                  src={user?.profile_photo}
                />
                <div className="text-left">
                  <p className="text-sm font-semibold text-brand-navy">
                    {[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'EDUNOVA Admin'}
                  </p>
                  <p className="text-xs uppercase tracking-[0.14em] text-slate-400">
                    {user?.role || 'guest'}
                  </p>
                </div>
              </button>
            }
            items={[
              { label: 'My Profile' },
              { label: role === 'super_admin' ? 'School Settings' : 'Institution Settings' },
              { label: 'Logout', onSelect: logout, destructive: true },
            ]}
          />
        </div>
      </div>
    </header>
  );
};

export const AppShell = () => (
  <div className="h-screen overflow-hidden bg-slate-50">
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar />
        <div className="flex-1 overflow-y-auto">
          <Suspense fallback={<div className="app-container py-6"><PageLoader /></div>}>
            <main className="app-container py-6 lg:py-8">
              <Outlet />
            </main>
          </Suspense>
        </div>
      </div>
    </div>
  </div>
);

export interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  decorativeWord?: string;
}

export const AuthLayout = ({
  title,
  description,
  children,
}: AuthLayoutProps) => (
  <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-xl sm:px-8">
      <p className="text-center text-xs font-semibold uppercase tracking-[0.42em] text-brand-gold">
        EDUNOVA
      </p>
      {title ? (
        <h1 className="mt-4 text-center text-2xl font-semibold text-brand-navy">{title}</h1>
      ) : null}
      {description ? <p className="mt-2 text-center text-sm text-slate-500">{description}</p> : null}
      <div className={title || description ? 'mt-8' : 'mt-6'}>{children}</div>
    </div>
  </div>
);
