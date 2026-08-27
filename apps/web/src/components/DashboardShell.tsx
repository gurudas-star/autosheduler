'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { api, setToken } from '@/lib/api';
import clsx from 'clsx';

type Workspace = {
  id: string;
  clientName: string;
};

type Me = {
  user: { name: string; email: string; role: string };
  agency: { name: string; slug: string };
};

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ href: string; label: string; icon: string; match: 'exact' | 'prefix' }>;
}> = [
  {
    label: 'Daily Work',
    items: [
      { href: '/dashboard', label: 'Dashboard Overview', icon: 'grid', match: 'exact' },
      { href: '/content', label: 'Content Pipeline', icon: 'file-text', match: 'prefix' },
      { href: '/calendar', label: 'Calendar Schedule', icon: 'calendar', match: 'prefix' },
      { href: '/board', label: 'Task Kanban Board', icon: 'kanban', match: 'prefix' },
    ],
  },
  {
    label: 'Publishing & Reviews',
    items: [
      { href: '/publishing', label: 'Publishing Queue', icon: 'send', match: 'prefix' },
      { href: '/approvals', label: 'Client Approvals', icon: 'check-circle', match: 'prefix' },
      { href: '/bulk', label: 'Bulk Scheduler', icon: 'layers', match: 'prefix' },
    ],
  },
  {
    label: 'Settings & Setup',
    items: [
      { href: '/reports', label: 'Reports & Analytics', icon: 'bar-chart', match: 'prefix' },
      { href: '/notifications', label: 'Notifications', icon: 'bell', match: 'prefix' },
      { href: '/settings/integrations', label: 'Live API App Keys', icon: 'key', match: 'prefix' },
    ],
  },
];

function getInitials(name?: string) {
  if (!name) return 'AF';
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function formatRole(role?: string) {
  if (!role) return 'Member';
  return role.replace(/_/g, ' ').toUpperCase();
}

function Icon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  switch (name) {
    case 'grid':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      );
    case 'file-text':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      );
    case 'kanban':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
        </svg>
      );
    case 'git-branch':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7a1 1 0 100-2 1 1 0 000 2zm0 0v10m0 0a1 1 0 100 2 1 1 0 000-2zm0-10a5 5 0 015 5v2.5M13 14.5a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0z" />
        </svg>
      );
    case 'send':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
        </svg>
      );
    case 'calendar':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'layers':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      );
    case 'check-circle':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'zap':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      );
    case 'bar-chart':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
    case 'bell':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      );
    case 'credit-card':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      );
    case 'chevron-down':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      );
    case 'plus':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
      );
    case 'logout':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
        </svg>
      );
    case 'building':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5m0 0v-5a2 2 0 012-2h2a2 2 0 012 2v5m-4 0h4m-8-12h.01M12 9h.01M15 9h.01M9 13h.01M12 13h.01M15 13h.01" />
        </svg>
      );
    case 'sun':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case 'moon':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
      );
    case 'key':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
        </svg>
      );
    case 'search':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      );
    case 'command':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M18 9a3 3 0 10-3-3h-3a3 3 0 10-3 3v3a3 3 0 103 3h3a3 3 0 103-3V9z" />
        </svg>
      );
    default:
      return null;
  }
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [unread, setUnread] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [isDark, setIsDark] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const wsDropdownRef = useRef<HTMLDivElement>(null);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  // Initialize theme mode
  useEffect(() => {
    const saved = localStorage.getItem('af_theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const activeDark = saved === 'dark' || (!saved && prefersDark);
    setIsDark(activeDark);
    if (activeDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  function toggleDarkMode() {
    setIsDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('af_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('af_theme', 'light');
      }
      return next;
    });
  }

  // Keyboard shortcut listener for Cmd/Ctrl + K
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 50);
    } else {
      setCmdQuery('');
    }
  }, [cmdOpen]);

  useEffect(() => {
    setSidebarOpen(false);
    setUserDropdownOpen(false);
    setCmdOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (wsDropdownRef.current && !wsDropdownRef.current.contains(event.target as Node)) {
        setWsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    Promise.all([
      api<Me>('/auth/me'),
      api<Workspace[]>('/workspaces'),
      api<Array<{ read: boolean }>>('/notifications').catch(() => []),
    ])
      .then(([m, w, notes]) => {
        setMe(m);
        setWorkspaces(w);
        setUnread(notes.filter((n) => !n.read).length);
        const stored = localStorage.getItem('af_workspace');
        const pick = w.find((x) => x.id === stored)?.id ?? w[0]?.id ?? '';
        setActiveId(pick);
        if (pick) localStorage.setItem('af_workspace', pick);
      })
      .catch(() => router.replace('/login'));
  }, [router, pathname]);

  function logout() {
    setToken(null);
    router.replace('/login');
  }

  function selectWorkspace(id: string) {
    setActiveId(id);
    localStorage.setItem('af_workspace', id);
    setSidebarOpen(false);
    setCmdOpen(false);
    router.push(`/workspaces/${id}`);
  }

  const composerHref = activeId
    ? `/workspaces/${activeId}/composer`
    : '/workspaces/new';

  const activeWorkspace = workspaces.find((w) => w.id === activeId);

  function canViewNavItem(href: string, role: string | undefined) {
    if (!role) return false;
    if (role === 'owner' || role === 'admin') return true;

    if (role === 'account_manager' || role === 'manager') {
      return (
        href === '/dashboard' ||
        href === '/content' ||
        href === '/board' ||
        href === '/publishing' ||
        href === '/calendar' ||
        href === '/approvals' ||
        href === '/reports' ||
        href === '/notifications'
      );
    }

    if (role === 'content' || role === 'creative' || role === 'qa' || role === 'creator') {
      return (
        href === '/dashboard' ||
        href === '/content' ||
        href === '/board' ||
        href === '/notifications'
      );
    }

    if (role === 'publisher') {
      return (
        href === '/dashboard' ||
        href === '/board' ||
        href === '/publishing' ||
        href === '/calendar' ||
        href === '/notifications'
      );
    }

    return href === '/dashboard';
  }

  const nav = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items
          .filter((item) => canViewNavItem(item.href, me?.user.role))
          .map((item) => ({
            ...item,
            active:
              item.match === 'exact'
                ? pathname === item.href
                : pathname.startsWith(item.href),
            badge: item.href === '/notifications' ? unread : 0,
          })),
      })).filter((g) => g.items.length > 0),
    [pathname, unread, me?.user.role],
  );

  // Command palette search items
  const cmdItems = useMemo(() => {
    const pages = nav.flatMap((g) => g.items);
    const q = cmdQuery.trim().toLowerCase();
    if (!q) {
      return {
        workspaces: workspaces.slice(0, 5),
        pages: pages.slice(0, 6),
      };
    }
    return {
      workspaces: workspaces.filter((w) => w.clientName.toLowerCase().includes(q)),
      pages: pages.filter((p) => p.label.toLowerCase().includes(q)),
    };
  }, [nav, workspaces, cmdQuery]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex antialiased">
      {/* Mobile Drawer Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm md:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sticky Sidebar Navigation */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex flex-col w-64 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm transition-transform duration-200 ease-in-out',
          'md:sticky md:top-0 md:h-screen md:shrink-0 md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Logo & Brand Section */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 dark:border-slate-800/80 px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-md shadow-teal-600/20 font-bold">
              <Icon name="zap" className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-display font-bold text-slate-900 dark:text-white text-base leading-tight tracking-tight">
                AgencyFlow
              </span>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest truncate max-w-[130px]">
                {me?.agency.name || 'Dashboard'}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
          >
            ✕
          </button>
        </div>

        {/* Workspace Quick Switcher */}
        <div className="p-3 shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Active Client Workspace
          </div>
          <div className="relative" ref={wsDropdownRef}>
            <button
              type="button"
              onClick={() => setWsDropdownOpen(!wsDropdownOpen)}
              className="flex items-center justify-between w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0"></span>
                <span className="truncate">{activeWorkspace?.clientName ?? 'Select Client'}</span>
              </div>
              <Icon name="chevron-down" className={clsx('w-3.5 h-3.5 text-slate-400 transition-transform duration-200', wsDropdownOpen && 'rotate-180')} />
            </button>

            {wsDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xl animate-rise max-h-60 overflow-y-auto no-scrollbar space-y-0.5">
                {workspaces.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      selectWorkspace(w.id);
                      setWsDropdownOpen(false);
                    }}
                    className={clsx(
                      'flex items-center justify-between w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors text-left cursor-pointer',
                      w.id === activeId
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-bold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80',
                    )}
                  >
                    <span className="truncate">{w.clientName}</span>
                    {w.id === activeId && (
                      <svg className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-6">
          <Link
            href={composerHref}
            className="flex items-center justify-center gap-2 w-full rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-teal-600/30 transition-all hover:shadow-md"
          >
            <Icon name="plus" className="w-4 h-4" />
            <span>Create New Post</span>
          </Link>

          <nav className="space-y-5">
            {nav.map((group) => (
              <div key={group.label} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {group.label}
                </div>
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      'group flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                      item.active
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100',
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        name={item.icon}
                        className={clsx('w-4 h-4 transition-colors', item.active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300')}
                      />
                      <span>{item.label}</span>
                    </div>
                    {item.badge ? (
                      <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer Info */}
        <div className="p-3 shrink-0 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
          <Link
            href="/workspaces/new"
            className="flex items-center justify-between w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 hover:bg-teal-50/50 dark:hover:bg-teal-950/40 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Icon name="plus" className="w-3.5 h-3.5 text-slate-400" />
              <span>Add Client Workspace</span>
            </div>
            <Icon name="building" className="w-3.5 h-3.5 text-slate-400" />
          </Link>
        </div>
      </aside>

      {/* Right Main Column with Independent Scroll */}
      <div className="flex flex-1 flex-col h-screen overflow-y-auto no-scrollbar min-w-0">
        {/* Industry Standard Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-4 md:px-8 backdrop-blur-md">
          {/* Left Header Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
            >
              ☰
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">{me?.agency.name || 'AgencyFlow'}</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-md border border-teal-200/60 dark:border-teal-800/60 flex items-center gap-1.5">
                <Icon name="building" className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                {activeWorkspace?.clientName || 'All Workspaces'}
              </span>
            </div>

            {/* Quick Search Button / Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden lg:flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 text-xs text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <Icon name="search" className="w-3.5 h-3.5 text-slate-400" />
              <span>Quick Search...</span>
              <kbd className="ml-4 rounded bg-slate-200/70 dark:bg-slate-700/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* Right Top Corner: Theme Toggle, Notifications, Admin Details & Logout Dropdown */}
          <div className="flex items-center gap-2 md:gap-3">
            {/* Dark Mode Toggle Button */}
            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              <Icon name={isDark ? 'sun' : 'moon'} className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            </button>

            {/* Notification Bell Icon */}
            <Link
              href="/notifications"
              className="relative rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Notifications"
            >
              <Icon name="bell" className="w-4 h-4" />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
                  {unread}
                </span>
              )}
            </Link>

            {/* Admin Details Badge & Profile Menu Dropdown (Top Right Corner) */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((v) => !v)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 p-1.5 pr-3 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-xs font-bold text-white shadow-xs">
                  {getInitials(me?.user.name)}
                </div>
                <div className="hidden md:flex flex-col text-left">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-tight">
                    {me?.user.name || 'Admin User'}
                  </span>
                  <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                    {formatRole(me?.user.role)}
                  </span>
                </div>
                <Icon name="chevron-down" className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {/* Dropdown Menu */}
              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-xl ring-1 ring-black/5 animate-rise z-50">
                  {/* User & Agency Details */}
                  <div className="border-b border-slate-100 dark:border-slate-800 p-3">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{me?.user.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{me?.user.email}</p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <span className="inline-block rounded-md bg-teal-100 dark:bg-teal-950/80 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:text-teal-300 uppercase">
                        {formatRole(me?.user.role)}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate">
                        {me?.agency.name}
                      </span>
                    </div>
                  </div>

                  {/* Links */}
                  <div className="py-1 space-y-0.5">
                    <Link
                      href={activeId ? `/workspaces/${activeId}/accounts` : '/dashboard'}
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
                    >
                      <Icon name="key" className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>Social Accounts</span>
                    </Link>
                    <button
                      type="button"
                      onClick={toggleDarkMode}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon name={isDark ? 'sun' : 'moon'} className="w-4 h-4 text-slate-400" />
                        <span>Theme Mode</span>
                      </div>
                      <span className="text-[10px] font-bold uppercase text-teal-600 dark:text-teal-400">
                        {isDark ? 'Dark' : 'Light'}
                      </span>
                    </button>
                    <Link
                      href="/reports"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Icon name="bar-chart" className="w-4 h-4 text-slate-400" />
                      <span>Performance Reports</span>
                    </Link>
                  </div>

                  {/* Prominent Top Right Corner Logout Button */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                    <button
                      type="button"
                      onClick={logout}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <span>Log Out</span>
                      <Icon name="logout" className="w-4 h-4 text-rose-500" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8">
          {children}
        </main>
      </div>

      {/* Floating Command Palette Modal (Ctrl + K) */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-slate-900/60 backdrop-blur-sm">
          <div
            className="fixed inset-0"
            onClick={() => setCmdOpen(false)}
          />
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-rise z-10">
            {/* Input Header */}
            <div className="flex items-center border-b border-slate-100 dark:border-slate-800 px-4 py-3 gap-3">
              <Icon name="search" className="w-5 h-5 text-slate-400 shrink-0" />
              <input
                ref={cmdInputRef}
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Search clients, workspace pages, actions..."
                className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <kbd className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div className="max-h-80 overflow-y-auto p-2 space-y-4 no-scrollbar">
              {/* Workspaces Group */}
              {cmdItems.workspaces.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Client Workspaces
                  </div>
                  {cmdItems.workspaces.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => selectWorkspace(w.id)}
                      className="flex items-center justify-between w-full rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <Icon name="building" className="w-4 h-4 text-slate-400" />
                        <span>{w.clientName}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal">Switch →</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Navigation Pages Group */}
              {cmdItems.pages.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Platform Navigation
                  </div>
                  {cmdItems.pages.map((p) => (
                    <Link
                      key={p.href}
                      href={p.href}
                      onClick={() => setCmdOpen(false)}
                      className="flex items-center justify-between w-full rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <Icon name={p.icon} className="w-4 h-4 text-slate-400" />
                        <span>{p.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal">Go →</span>
                    </Link>
                  ))}
                </div>
              )}

              {/* Quick Actions */}
              <div>
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Quick Actions
                </div>
                <Link
                  href={composerHref}
                  onClick={() => setCmdOpen(false)}
                  className="flex items-center justify-between w-full rounded-xl px-3 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Icon name="plus" className="w-4 h-4 text-teal-600" />
                    <span>Create New Post Draft</span>
                  </div>
                  <span className="text-[10px] font-bold">New Post</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
