import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo';
import { RouteLoadingFallback } from '../components/common/RouteLoadingFallback';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { getDashboardPathForRole } from '../features/auth/roleRoutes';
import { useAuth } from '../features/auth/useAuth';
import type { UserRole } from '../features/auth/types';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

function NavIcon({ path }: { path: string }) {
  switch (path) {
    case 'dashboard':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      );
    case 'passport':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'assessments':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      );
    case 'attempts':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </svg>
      );
    case 'users':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'employers':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="16" height="20" x="4" y="2" rx="2" ry="2" />
          <path d="M9 22v-4h6v4" />
          <path d="M8 6h.01" />
          <path d="M16 6h.01" />
          <path d="M12 6h.01" />
          <path d="M12 10h.01" />
          <path d="M12 14h.01" />
          <path d="M16 10h.01" />
          <path d="M16 14h.01" />
          <path d="M8 10h.01" />
          <path d="M8 14h.01" />
        </svg>
      );
    case 'talent':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case 'shortlist':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
        </svg>
      );
    case 'submissions':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M16 13H8" />
          <path d="M16 17H8" />
        </svg>
      );
    case 'skills':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="m2 17 10 5 10-5" />
          <path d="m2 12 10 5 10-5" />
        </svg>
      );
    case 'integrity':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
      );
    case 'pipeline':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2v20" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case 'account':
    default:
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M20 21a8 8 0 0 0-16 0" />
        </svg>
      );
  }
}

function getPortalLabel(role?: UserRole): string {
  switch (role) {
    case 'CANDIDATE':
      return 'Candidate Portal';
    case 'EMPLOYER':
      return 'Employer Portal';
    case 'ADMIN':
      return 'Admin Console';
    default:
      return 'Workspace';
  }
}

function getSectionLabel(pathname: string, navItems: NavItem[]): string {
  const matched = navItems.find(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
  if (matched) {
    return matched.label;
  }
  if (pathname.startsWith('/employer/candidates/')) {
    return 'Candidate Passport';
  }
  if (pathname === '/unauthorized') {
    return 'Access Restricted';
  }
  return 'Overview';
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/';

  const navItems: NavItem[] = user
    ? [
        { to: dashboardPath, label: 'Dashboard', icon: <NavIcon path="dashboard" /> },
        ...(user.role === 'CANDIDATE'
          ? [
              { to: '/candidate/passport', label: 'Skill Passport', icon: <NavIcon path="passport" /> },
              { to: '/assessments', label: 'Assessments', icon: <NavIcon path="assessments" /> },
              { to: '/candidate/profile', label: 'Candidate Profile', icon: <NavIcon path="account" /> },
            ]
          : []),
        ...(user.role === 'EMPLOYER'
          ? [
              { to: '/employer/talent', label: 'Talent Discovery', icon: <NavIcon path="talent" /> },
              { to: '/employer/shortlist', label: 'Shortlist', icon: <NavIcon path="shortlist" /> },
              { to: '/employer/pipeline', label: 'Hiring Pipeline', icon: <NavIcon path="pipeline" /> },
              { to: '/employer/company', label: 'Company Profile', icon: <NavIcon path="employers" /> },
            ]
          : []),
        ...(user.role === 'ADMIN'
          ? [
              { to: '/admin/users', label: 'Manage Users', icon: <NavIcon path="users" /> },
              { to: '/admin/employers', label: 'Employers', icon: <NavIcon path="employers" /> },
              { to: '/admin/assessments', label: 'Manage Assessments', icon: <NavIcon path="assessments" /> },
              { to: '/admin/attempts', label: 'Assessment Attempts', icon: <NavIcon path="attempts" /> },
              { to: '/admin/integrity-reviews', label: 'Integrity Reviews', icon: <NavIcon path="integrity" /> },
              { to: '/admin/integrity-appeals', label: 'Integrity Appeals', icon: <NavIcon path="integrity" /> },
              { to: '/admin/submissions', label: 'Review Submissions', icon: <NavIcon path="submissions" /> },
              { to: '/admin/skills', label: 'Skill Catalog', icon: <NavIcon path="skills" /> },
            ]
          : []),
        { to: '/profile', label: 'Account', icon: <NavIcon path="account" /> },
      ]
    : [];

  const portalLabel = getPortalLabel(user?.role);
  const sectionLabel = getSectionLabel(location.pathname, navItems);
  const displayName =
    user && (user.first_name || user.last_name)
      ? `${user.first_name} ${user.last_name}`.trim()
      : user?.email;

  const renderNavLinks = (onNavigate?: () => void) => (
    <ul className="space-y-1">
      {navItems.map((item) => {
        const isActive =
          location.pathname === item.to ||
          (item.to !== dashboardPath && location.pathname.startsWith(`${item.to}/`));
        return (
          <li key={item.to}>
            <Link
              to={item.to}
              aria-current={isActive ? 'page' : undefined}
              onClick={onNavigate}
              className={`group relative flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors duration-150 ${
                isActive
                  ? 'bg-accent-tint font-semibold text-accent-primary'
                  : 'font-medium text-ink-secondary hover:bg-elevated hover:text-ink-primary'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-accent-primary"
                />
              )}
              <span
                className={`shrink-0 transition-opacity ${
                  isActive ? 'text-accent-primary' : 'opacity-80 group-hover:opacity-100'
                }`}
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink-primary lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent-primary focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-accent-contrast focus:shadow-[var(--shadow-elevated)]"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line-subtle bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-14 shrink-0 items-center border-b border-line-subtle px-4">
          <Link to="/" aria-label="Global Skill-To-Job OS Home" className="min-w-0">
            <BrandLogo />
          </Link>
        </div>

        {user && (
          <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-5">
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
              Workspace
            </p>
            {renderNavLinks()}
          </nav>
        )}

        <div className="shrink-0 space-y-2.5 border-t border-line-subtle p-3.5">
          {user && (
            <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-ink-primary">{displayName}</p>
                <Badge variant="accent">{user.role}</Badge>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-ink-secondary">{user.email}</p>
            </div>
          )}
          <ThemeToggle showLabel className="w-full justify-start" />
        </div>
      </aside>

      {/* Main Content Area + Top Bars */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Top Utility Bar */}
        <header className="hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-line-subtle bg-surface px-6 lg:flex lg:px-10">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="truncate text-ink-muted">{portalLabel}</span>
            <span aria-hidden="true" className="text-line-strong">
              /
            </span>
            <span className="truncate font-semibold text-ink-primary">{sectionLabel}</span>
          </div>

          {user && (
            <div className="flex shrink-0 items-center gap-3">
              <span className="max-w-56 truncate text-xs font-medium text-ink-secondary">
                {user.email}
              </span>
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                Log out
              </Button>
            </div>
          )}
        </header>

        {/* Mobile Header */}
        <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface lg:hidden">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <Link to="/" aria-label="Global Skill-To-Job OS Home" className="min-w-0">
              <BrandLogo compact />
            </Link>

            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <button
                ref={menuButtonRef}
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="auth-mobile-nav"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3 text-xs font-semibold text-ink-primary transition-colors duration-150 hover:border-line-strong hover:bg-elevated"
              >
                {mobileMenuOpen ? 'Close' : 'Menu'}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && user && (
          <div className="lg:hidden">
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/50"
            />
            <div
              id="auth-mobile-nav"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile workspace navigation"
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line-subtle bg-surface shadow-[var(--shadow-elevated)]"
            >
              <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line-subtle px-4">
                <Link
                  to="/"
                  aria-label="Global Skill-To-Job OS Home"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-0"
                >
                  <BrandLogo compact />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    menuButtonRef.current?.focus();
                  }}
                >
                  Close
                </Button>
              </div>

              <nav
                aria-label="Mobile workspace navigation"
                className="flex-1 overflow-y-auto px-3 py-4"
              >
                <p className="mb-2 px-3 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                  Workspace
                </p>
                {renderNavLinks(() => setMobileMenuOpen(false))}
              </nav>

              <div className="shrink-0 space-y-3 border-t border-line-subtle p-4">
                <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-ink-primary">{displayName}</p>
                    <Badge variant="accent">{user.role}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                    Signed in as <span className="font-medium text-ink-primary">{user.email}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <ThemeToggle showLabel className="flex-1 justify-start" />
                  <Button variant="secondary" size="sm" onClick={handleLogout}>
                    Log out
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-8"
        >
          <Suspense fallback={<RouteLoadingFallback compact />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
