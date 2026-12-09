import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthContext, type AuthContextValue } from '../../auth/authContextInstance';
import type { AuthUser } from '../../auth/types';
import { SkillNetworkHeroVisual } from '../components/SkillNetworkHeroVisual';

vi.mock('../components/SkillNetworkScene', () => ({
  default: ({ isPaused }: { isPaused: boolean }) => (
    <div data-testid="mock-3d-scene" data-paused={String(isPaused)}>
      Mock 3D Scene
    </div>
  ),
}));

function makeAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshProfile: vi.fn(),
    updateProfile: vi.fn(),
    ...overrides,
  };
}

describe('Homepage & Public Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders hero, all core sections, public navbar links, and CTA destinations', () => {
    render(
      <AuthContext.Provider value={makeAuthContext()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Prove Your Skills\. Build Your Future\./i }),
    ).toBeInTheDocument();

    const primaryCtas = screen.getAllByRole('link', { name: 'Build Your Skill Passport' });
    expect(primaryCtas.length).toBeGreaterThanOrEqual(1);
    expect(primaryCtas[0]).toHaveAttribute('href', '/register');

    const secondaryCta = screen.getByRole('link', { name: 'Explore How It Works' });
    expect(secondaryCta).toHaveAttribute('href', '#how-it-works');

    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute('href', '/register');

    // Verify all landing sections exist
    expect(screen.getByText('The Problem')).toBeInTheDocument();
    expect(screen.getByText('The Solution')).toBeInTheDocument();
    expect(screen.getAllByText('How It Works').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('For Candidates').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('For Employers').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Trust & Verification')).toBeInTheDocument();
    expect(screen.getByText('Self-Reported Skills')).toBeInTheDocument();
    expect(screen.getByText('Skills Supported by Evidence')).toBeInTheDocument();
    expect(screen.getByText('Formally Verified Skills')).toBeInTheDocument();
    expect(screen.getByText('Example Skill Passport Record')).toBeInTheDocument();
    expect(screen.queryByText(/Planned milestone/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Discovery Coming Soon/i)).not.toBeInTheDocument();
  });

  it('toggles responsive mobile navigation menu', async () => {
    const user = userEvent.setup();
    render(
      <AuthContext.Provider value={makeAuthContext()}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuButton);
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeInTheDocument();
  });

  it('routes authenticated users to their role dashboard from homepage CTA', () => {
    const employerUser: AuthUser = {
      id: 'emp-1',
      email: 'emp@example.com',
      first_name: 'Grace',
      last_name: 'Hopper',
      role: 'EMPLOYER',
      is_active: true,
      date_joined: '2026-12-06T00:00:00Z',
    };

    render(
      <AuthContext.Provider value={makeAuthContext({ user: employerUser, isAuthenticated: true })}>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByRole('link', { name: 'Go to Dashboard' })).toHaveAttribute(
      'href',
      '/employer/dashboard',
    );
    const workspaceLinks = screen.getAllByRole('link', { name: 'Open Your Workspace' });
    expect(workspaceLinks.length).toBeGreaterThanOrEqual(1);
    expect(workspaceLinks[0]).toHaveAttribute('href', '/employer/dashboard');
  });
});

describe('SkillNetworkHeroVisual fallbacks & motion controls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders static fallback when WebGL is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    render(<SkillNetworkHeroVisual />);

    expect(
      screen.getByRole('img', { name: 'Static skill network visual (WebGL unavailable)' }),
    ).toBeInTheDocument();
  });

  it('renders static fallback when prefers-reduced-motion is enabled', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<SkillNetworkHeroVisual />);

    expect(
      screen.getByRole('img', { name: 'Static skill network visual (reduced motion enabled)' }),
    ).toBeInTheDocument();
  });

  it('renders lazy 3D scene and supports pause/resume toggle when WebGL is available', async () => {
    vi.stubGlobal('WebGLRenderingContext', function MockWebGL() {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    const user = userEvent.setup();
    render(<SkillNetworkHeroVisual />);

    const scene = await screen.findByTestId('mock-3d-scene');
    expect(scene).toHaveAttribute('data-paused', 'false');

    await user.click(screen.getByRole('button', { name: 'Pause motion' }));
    expect(scene).toHaveAttribute('data-paused', 'true');
    expect(screen.getByRole('button', { name: 'Resume motion' })).toBeInTheDocument();
  });
});
