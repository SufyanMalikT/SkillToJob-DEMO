import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { getDashboardPathForRole } from '../../auth/roleRoutes';
import { useAuth } from '../../auth/useAuth';

const NAV_LINKS = [
  { href: '#top', label: 'Home' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#for-candidates', label: 'For Candidates' },
  { href: '#for-employers', label: 'For Employers' },
];

export function PublicNavbar() {
  const { user, isAuthenticated } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/login';

  return (
    <header className="sticky top-0 z-40 border-b border-line-subtle bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link to="/" aria-label="Global Skill-To-Job OS Home" className="shrink-0">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated && user ? (
            <Link
              to={dashboardPath}
              className="rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-[var(--radius-control)] px-3.5 py-2 text-sm font-medium text-ink-secondary transition hover:bg-elevated hover:text-ink-primary"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 shadow-[0_0_20px_-6px_rgba(6,182,212,0.55)] transition hover:bg-accent-bright"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="public-mobile-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg border border-line-subtle bg-surface px-3 py-2 text-xs font-semibold text-ink-primary md:hidden"
        >
          {mobileOpen ? 'Close' : 'Menu'}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="public-mobile-menu"
          className="border-t border-line-subtle bg-surface px-4 py-4 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-elevated hover:text-ink-primary"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line-subtle pt-3">
              {isAuthenticated && user ? (
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-[var(--radius-control)] bg-accent-primary px-4 py-2.5 text-center text-sm font-semibold text-slate-950"
                >
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2.5 text-center text-sm font-medium text-ink-primary"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-[var(--radius-control)] bg-accent-primary px-4 py-2.5 text-center text-sm font-semibold text-slate-950"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
