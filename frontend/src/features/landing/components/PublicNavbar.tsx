import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { ThemeToggle } from '../../../components/common/ThemeToggle';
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
    <header className="pub-nav sticky top-0 z-40 border-b">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="Global Skill-To-Job OS Home" className="min-w-0 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-bright">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="pub-nav-link rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          <ThemeToggle />
          {isAuthenticated && user ? (
            <Link
              to={dashboardPath}
              className="pub-nav-primary-btn inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap"
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="pub-nav-ghost-btn inline-flex h-9 items-center justify-center rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="pub-nav-primary-btn inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="pub-nav-menu-btn inline-flex min-h-[38px] items-center justify-center rounded-lg border px-3 text-xs font-semibold"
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
            className="fixed inset-0 top-16 z-30 bg-black/45 backdrop-blur-[2px] lg:hidden"
          />
          <div
            id="public-mobile-menu"
            className="pub-nav-drawer relative z-40 border-t px-4 py-4 sm:px-6 lg:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="pub-nav-link flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-3 flex flex-col gap-2.5 border-t border-line-subtle pt-4">
                {isAuthenticated && user ? (
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="pub-nav-primary-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-lg px-4 text-sm font-semibold"
                  >
                    Go to Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="pub-nav-secondary-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border px-4 text-sm font-semibold"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileOpen(false)}
                      className="pub-nav-primary-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-lg px-4 text-sm font-semibold"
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
