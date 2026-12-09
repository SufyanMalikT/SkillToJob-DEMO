import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../common/ThemeToggle';
import { Dialog } from '../ui/Dialog';
import { Pagination } from '../ui/Pagination';
import { EmptyState, ErrorAlert, LoadingState } from '../ui/StateFeedback';
import { Tabs } from '../ui/Tabs';
import { ToastProvider } from '../ui/Toast';
import { useToast } from '../ui/useToast';
import { AuthContext, type AuthContextValue } from '../../features/auth/authContextInstance';
import { PublicNavbar } from '../../features/landing/components/PublicNavbar';
import { ThemeProvider } from '../../features/theme/ThemeProvider';
import { THEME_STORAGE_KEY } from '../../features/theme/themeContext';
import { AppLayout } from '../../layouts/AppLayout';

function ToastTester() {
  const { showToast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        showToast({
          title: 'Changes saved',
          description: 'Your skill profile has been updated.',
          variant: 'success',
        })
      }
    >
      Trigger toast
    </button>
  );
}

describe('Shared UI & Theme Foundation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
  });

  it('toggles light and dark themes and persists selection to localStorage', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle showLabel />
      </ThemeProvider>,
    );

    const button = screen.getByRole('button', { name: 'Switch to dark theme' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(button);
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('renders accessible Tabs and invokes onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Tabs
        ariaLabel="Passport sections"
        value="verified"
        onChange={onChange}
        options={[
          { value: 'verified', label: 'Verified', count: 3 },
          { value: 'self', label: 'Self-Reported', count: 2 },
        ]}
      />,
    );

    expect(screen.getByRole('tab', { name: /Verified/ })).toHaveAttribute('aria-selected', 'true');
    const selfTab = screen.getByRole('tab', { name: /Self-Reported/ });
    expect(selfTab).toHaveAttribute('aria-selected', 'false');

    await user.click(selfTab);
    expect(onChange).toHaveBeenCalledWith('self');
  });

  it('renders Pagination controls and disables boundaries', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={1}
        totalPages={3}
        totalCount={45}
        itemLabel="candidate"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    const nextBtn = screen.getByRole('button', { name: 'Next' });
    expect(nextBtn).toBeEnabled();
    await user.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('renders Dialog and closes on button click and Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Inspect Record" eyebrow="Review">
        <p>Dialog content</p>
      </Dialog>,
    );

    expect(screen.getByRole('dialog', { name: 'Inspect Record' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders EmptyState, ErrorAlert, LoadingState, and dismissible Toast notifications', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <ToastProvider>
        <EmptyState title="No assessments" description="Create your first assessment." />
        <ErrorAlert message="Failed to load" onRetry={onRetry} />
        <LoadingState label="Loading items" rows={2} />
        <ToastTester />
      </ToastProvider>,
    );

    expect(screen.getByRole('heading', { name: 'No assessments' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status', { name: 'Loading items' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trigger toast' }));
    expect(screen.getByText('Changes saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Changes saved')).not.toBeInTheDocument();
  });

  it('renders AppLayout skip link, workspace top bar, and Escape-dismissible mobile drawer', async () => {
    const user = userEvent.setup();
    const authValue: AuthContextValue = {
      user: {
        id: 'user-1',
        email: 'candidate@skilltojob.dev',
        first_name: 'Ada',
        last_name: 'Lovelace',
        role: 'CANDIDATE',
        is_active: true,
        date_joined: '2026-12-06T00:00:00Z',
      },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
      refreshProfile: vi.fn(),
      updateProfile: vi.fn(),
    };

    render(
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={['/candidate/passport']}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/candidate/passport" element={<div>Passport Content</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>,
    );

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByText('Candidate Portal')).toBeInTheDocument();

    const menuButton = screen.getByRole('button', { name: 'Menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuButton);
    expect(screen.getByRole('navigation', { name: 'Mobile workspace navigation' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('navigation', { name: 'Mobile workspace navigation' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens and Escape-dismisses PublicNavbar mobile navigation', async () => {
    const user = userEvent.setup();
    const authValue: AuthContextValue = {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      refreshProfile: vi.fn(),
      updateProfile: vi.fn(),
    };

    render(
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter>
            <PublicNavbar />
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>,
    );

    const openBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(openBtn);
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
