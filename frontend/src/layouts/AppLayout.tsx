import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { getDashboardPathForRole } from '../features/auth/roleRoutes';
import { useAuth } from '../features/auth/useAuth';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/';

  const navItems = user
    ? [
        { to: dashboardPath, label: 'Dashboard' },
        ...(user.role === 'CANDIDATE'
          ? [
              { to: '/candidate/passport', label: 'Skill Passport' },
              { to: '/assessments', label: 'Assessments' },
              { to: '/candidate/profile', label: 'Candidate Profile' },
            ]
          : []),
        ...(user.role === 'EMPLOYER'
          ? [
              { to: '/employer/talent', label: 'Talent Discovery' },
              { to: '/employer/shortlist', label: 'Shortlist' },
            ]
          : []),
        ...(user.role === 'ADMIN'
          ? [
              { to: '/admin/users', label: 'Manage Users' },
              { to: '/admin/employers', label: 'Employers' },
              { to: '/admin/assessments', label: 'Manage Assessments' },
              { to: '/admin/attempts', label: 'Assessment Attempts' },
              { to: '/admin/submissions', label: 'Review Submissions' },
              { to: '/admin/skills', label: 'Skill Catalog' },
            ]
          : []),
        { to: '/profile', label: 'Account' },
      ]
    : [];

  const renderNavLinks = (onNavigate?: () => void) => (
    <ul className="space-y-1.5">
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
              className={`flex items-center justify-between rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-accent-bright bg-elevated text-ink-primary'
                  : 'border-transparent text-ink-secondary hover:bg-elevated/60 hover:text-ink-primary'
              }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent-bright" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink-primary lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-line-subtle bg-surface p-5 lg:flex">
        <div>
          <Link to="/" aria-label="Global Skill-To-Job OS Home" className="block">
            <BrandLogo />
          </Link>

          {user && (
            <nav aria-label="Workspace navigation" className="mt-8">
              <p className="mb-2.5 px-3 font-mono text-[11px] tracking-widest text-ink-muted uppercase">
                Workspace
              </p>
              {renderNavLinks()}
            </nav>
          )}
        </div>

        {user && (
          <div className="space-y-3 border-t border-line-subtle pt-4">
            <div className="rounded-lg bg-canvas/60 px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-ink-primary">{user.email}</p>
              <div className="mt-1.5">
                <Badge variant="accent">{user.role}</Badge>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout} className="w-full">
              Log out
            </Button>
          </div>
        )}
      </aside>

      {/* Mobile Header */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-line-subtle bg-surface lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <Link to="/" aria-label="Global Skill-To-Job OS Home">
              <BrandLogo compact />
            </Link>

            <div className="flex items-center gap-2">
              {user && (
                <Button variant="secondary" size="sm" onClick={handleLogout}>
                  Log out
                </Button>
              )}
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="auth-mobile-nav"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="rounded-lg border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-primary"
              >
                {mobileMenuOpen ? 'Close' : 'Menu'}
              </button>
            </div>
          </div>

          {mobileMenuOpen && user && (
            <div id="auth-mobile-nav" className="border-t border-line-subtle px-4 py-3">
              <nav aria-label="Mobile workspace navigation">
                {renderNavLinks(() => setMobileMenuOpen(false))}
              </nav>
              <p className="mt-3 border-t border-line-subtle pt-2.5 text-xs text-ink-muted">
                Signed in as <span className="text-ink-primary">{user.email}</span> ({user.role})
              </p>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
