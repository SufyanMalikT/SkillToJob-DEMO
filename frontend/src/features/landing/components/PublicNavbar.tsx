import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { ThemeToggle } from '../../../components/common/ThemeToggle';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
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
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/login';

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line-subtle bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" aria-label="Global Skill-To-Job OS Home" className="min-w-0 shrink-0">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-[var(--radius-control)] px-3 py-1.5 text-sm font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:bg-elevated hover:text-ink-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <ThemeToggle />
          {isAuthenticated && user ? (
            <Link
              to={dashboardPath}
              className={buttonClassNames({ variant: 'primary', size: 'sm' })}
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className={buttonClassNames({ variant: 'ghost', size: 'sm' })}
              >
                Login
              </Link>
              <Link
                to="/register"
                className={buttonClassNames({ variant: 'primary', size: 'sm' })}
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-8 items-center justify-center rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3 text-xs font-semibold text-ink-primary transition-colors duration-150 hover:border-line-strong hover:bg-elevated"
          >
            {mobileOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 top-16 z-30 bg-black/40 md:hidden"
          />
          <div
            id="public-mobile-menu"
            className="relative z-40 border-t border-line-subtle bg-surface px-4 py-4 shadow-[var(--shadow-elevated)] md:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-[var(--radius-control)] px-3 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-elevated hover:text-ink-primary"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-3 flex flex-col gap-2 border-t border-line-subtle pt-3">
                {isAuthenticated && user ? (
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className={buttonClassNames({ variant: 'primary', size: 'md', className: 'w-full' })}
                  >
                    Go to Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className={buttonClassNames({ variant: 'secondary', size: 'md', className: 'w-full' })}
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileOpen(false)}
                      className={buttonClassNames({ variant: 'primary', size: 'md', className: 'w-full' })}
                    >
                      Get Started
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
