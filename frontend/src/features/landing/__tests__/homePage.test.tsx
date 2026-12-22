import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthContext, type AuthContextValue } from '../../auth/authContextInstance';
import type { AuthUser } from '../../auth/types';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { FinalCtaSection } from '../components/FinalCtaSection';
import { HeroPassportShowcase } from '../components/HeroPassportShowcase';
import { HowItWorksSection } from '../components/HowItWorksSection';
import { MarketplaceSection } from '../components/MarketplaceSection';
import { ProblemSection } from '../components/ProblemSection';
import { PublicFooter } from '../components/PublicFooter';
import { PublicNavbar } from '../components/PublicNavbar';
import { SkillNetworkHeroVisual } from '../components/SkillNetworkHeroVisual';
import { SolutionSection } from '../components/SolutionSection';
import { TrustSection } from '../components/TrustSection';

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
      screen.getByRole('heading', { level: 1, name: /Your skills deserve to be seen\./i }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('figure', {
        name: /Illustrative 3D preview of a verified Skill Passport/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Illustrative sample')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-3d-scene')).not.toBeInTheDocument();

    const primaryCtas = screen.getAllByRole('link', { name: 'Build Your Skill Passport' });
    expect(primaryCtas.length).toBeGreaterThanOrEqual(1);
    expect(primaryCtas[0]).toHaveAttribute('href', '/register');

    const secondaryCta = screen.getByRole('link', { name: 'Explore How It Works' });
    expect(secondaryCta).toHaveAttribute('href', '#how-it-works');

    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute('href', '/register');

    // Verify all landing sections exist
    expect(screen.getAllByText('The Problem').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('The Solution').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('How It Works').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('For Candidates').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('For Employers').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Trust & Verification').length).toBeGreaterThanOrEqual(2);
    const trustSection = document.getElementById('trust');
    expect(trustSection).toBeInTheDocument();
    expect(within(trustSection!).getAllByText('SELF_REPORTED').length).toBeGreaterThanOrEqual(1);
    expect(within(trustSection!).getAllByText('VERIFIED').length).toBeGreaterThanOrEqual(1);
    expect(within(trustSection!).queryByText('Skills Supported by Evidence')).not.toBeInTheDocument();
    expect(within(trustSection!).queryByText('Formally Verified Skills')).not.toBeInTheDocument();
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

describe('HeroPassportShowcase motion & accessibility', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders clearly labeled illustrative Skill Passport credentials without WebGL', () => {
    render(<HeroPassportShowcase />);

    expect(screen.getByText('Illustrative sample')).toBeInTheDocument();
    expect(screen.getByText('Aria Rivera')).toBeInTheDocument();
    expect(screen.getByText('REST API Architecture')).toBeInTheDocument();
    expect(screen.getByText('94%')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL Query Tuning')).toBeInTheDocument();
    expect(screen.getByText('89%')).toBeInTheDocument();
    expect(screen.getByText('Cloud Deployment Flow')).toBeInTheDocument();
    expect(screen.getByText('82%')).toBeInTheDocument();
    expect(screen.getByText('Rubric Evidence')).toBeInTheDocument();
    expect(screen.getByText('Rubric Verified')).toBeInTheDocument();
    expect(screen.getByText('Employer Discoverable')).toBeInTheDocument();
  });

  it('disables pointer tilt when prefers-reduced-motion is enabled', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches:
          query === '(prefers-reduced-motion: reduce)' ||
          query === '(hover: hover) and (pointer: fine)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<HeroPassportShowcase />);

    const figure = screen.getByRole('figure', {
      name: /Illustrative 3D preview of a verified Skill Passport/i,
    });
    expect(figure).toHaveAttribute('data-tilt-enabled', 'false');
  });

  it('disables pointer tilt on touch/coarse pointer devices', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<HeroPassportShowcase />);

    const figure = screen.getByRole('figure', {
      name: /Illustrative 3D preview of a verified Skill Passport/i,
    });
    expect(figure).toHaveAttribute('data-tilt-enabled', 'false');
  });

  it('enables pointer tilt on desktop fine-pointer devices when motion is allowed', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(hover: hover) and (pointer: fine)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<HeroPassportShowcase />);

    const figure = screen.getByRole('figure', {
      name: /Illustrative 3D preview of a verified Skill Passport/i,
    });
    expect(figure).toHaveAttribute('data-tilt-enabled', 'true');
  });
});

describe('ProblemSection — Dark Editorial Milestone 2A', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders editorial headline, anchor id, illustrative comparison panels, and all three problem themes', () => {
    const { container } = render(<ProblemSection />);

    const section = container.querySelector('#the-problem');
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText('The Problem')).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent(/CVs tell\.\s*Skills prove\./i);

    expect(screen.getByText('Illustrative comparison')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'CV Claim' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Demonstrated Evidence' }),
    ).toBeInTheDocument();

    // Left panel rows
    expect(screen.getByText('4 years')).toBeInTheDocument();
    expect(screen.getByText('Advanced')).toBeInTheDocument();
    expect(screen.getByText('Familiar')).toBeInTheDocument();
    expect(screen.getByText(/Unverified self-report/i)).toBeInTheDocument();

    // Right panel rows
    expect(screen.getByText(/Timed assessment · Rubric score recorded/i)).toBeInTheDocument();
    expect(screen.getByText(/Practical query task · Execution plan attached/i)).toBeInTheDocument();
    expect(screen.getByText(/Walkthrough submission · Human review logged/i)).toBeInTheDocument();

    // Three problem themes
    expect(screen.getByText('Signal Gap')).toBeInTheDocument();
    expect(screen.getByText('Access Barrier')).toBeInTheDocument();
    expect(screen.getByText('Evaluation Friction')).toBeInTheDocument();
  });

  it('keeps content immediately visible when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);

    const { container } = render(<ProblemSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });

  it('keeps content immediately visible when prefers-reduced-motion is reduce even with IntersectionObserver', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );

    const { container } = render(<ProblemSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });

  it('reveals tall elements when scrolled past their top edge even if below threshold ratio', async () => {
    const callbacks: IntersectionObserverCallback[] = [];
    const disconnectSpy = vi.fn();

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe = vi.fn();
        disconnect = disconnectSpy;
        unobserve = vi.fn();
      },
    );

    const { container } = render(<ProblemSection />);
    const { act } = await import('@testing-library/react');

    expect(callbacks).toHaveLength(3);
    act(() => {
      for (const cb of callbacks) {
        cb(
          [
            {
              isIntersecting: false,
              boundingClientRect: { top: -120, bottom: 260 } as DOMRectReadOnly,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      }
    });

    const revealNodes = container.querySelectorAll('[data-revealed]');
    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
    expect(disconnectSpy.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});

describe('SolutionSection — Editorial Milestone 2B', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders anchor id, exact label, editorial headline, illustrative record label, progression, and three distinct competency rows', () => {
    const { container } = render(<SolutionSection />);

    const section = container.querySelector('#the-solution');
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText('The Solution')).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent(/One passport\.\s*Proof behind every skill\./i);

    expect(screen.getByText('Example Skill Passport Record')).toBeInTheDocument();
    expect(
      screen.getByText('Illustrative sample — not a live candidate record'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sample Candidate')).toBeInTheDocument();
    expect(screen.getByText('Visibility: Employers Only')).toBeInTheDocument();
    expect(screen.getByText('Read-only view')).toBeInTheDocument();

    // Declared -> Assessed -> Verified progression
    const progression = screen.getByRole('list', { name: 'Skill verification progression' });
    expect(within(progression).getByText('Declared')).toBeInTheDocument();
    expect(within(progression).getByText('Assessed')).toBeInTheDocument();
    expect(within(progression).getByText('Verified')).toBeInTheDocument();

    // All three competency rows and semantic status distinctions
    const restRow = screen.getByRole('button', { name: /REST API Architecture/i });
    const postgresRow = screen.getByRole('button', { name: /PostgreSQL Query Tuning/i });
    const containerRow = screen.getByRole('button', { name: /Container Orchestration/i });

    expect(restRow).toHaveAttribute('aria-pressed', 'true');
    expect(postgresRow).toHaveAttribute('aria-pressed', 'false');
    expect(containerRow).toHaveAttribute('aria-pressed', 'false');

    expect(within(restRow).getByText('Verified')).toBeInTheDocument();
    expect(within(restRow).getByText('Admin Evaluated')).toBeInTheDocument();
    expect(within(postgresRow).getByText('Auto-Graded')).toBeInTheDocument();
    expect(within(postgresRow).getByText(/not a separate verification tier/i)).toBeInTheDocument();
    expect(within(containerRow).getByText('Self-Reported')).toBeInTheDocument();
  });

  it('updates the accessible evidence inspector when selecting different competency rows and shows empty state for self-reported skill', async () => {
    const user = userEvent.setup();
    render(<SolutionSection />);

    // Default selection: REST API Architecture
    const inspector = screen.getByRole('region', { name: 'REST API Architecture' });
    expect(within(inspector).getByText(/REST API Design Practical/i)).toBeInTheDocument();
    expect(within(inspector).getByText(/Admin Evaluated \(rubric review\)/i)).toBeInTheDocument();
    expect(
      within(inspector).getByText(/Recorded upon finalization \(no live timestamp\)/i),
    ).toBeInTheDocument();

    // Select PostgreSQL Query Tuning (Auto-Graded evaluation source)
    const postgresRow = screen.getByRole('button', { name: /PostgreSQL Query Tuning/i });
    await user.click(postgresRow);

    expect(postgresRow).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: /REST API Architecture/i }),
    ).toHaveAttribute('aria-pressed', 'false');

    const pgInspector = screen.getByRole('region', { name: 'PostgreSQL Query Tuning' });
    expect(within(pgInspector).getByText(/PostgreSQL Query Optimization Quiz/i)).toBeInTheDocument();
    expect(
      within(pgInspector).getByText(/Auto-Graded \(objective MCQ scoring\)/i),
    ).toBeInTheDocument();

    // Select Container Orchestration (Self-Reported — no assessment evidence)
    const containerRow = screen.getByRole('button', { name: /Container Orchestration/i });
    await user.click(containerRow);

    expect(containerRow).toHaveAttribute('aria-pressed', 'true');
    const selfInspector = screen.getByRole('region', { name: 'Container Orchestration' });
    expect(
      within(selfInspector).getByText('No assessment evidence recorded in this example.'),
    ).toBeInTheDocument();
    expect(within(selfInspector).queryByText(/Assessment title/i)).not.toBeInTheDocument();
  });

  it('keeps SolutionSection visible when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);

    const { container } = render(<SolutionSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });

  it('keeps SolutionSection visible when prefers-reduced-motion is reduce even with IntersectionObserver', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );

    const { container } = render(<SolutionSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });
});

describe('HowItWorksSection — Editorial Milestone 2C', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders anchor id, exact label, editorial headline, exactly three ordered stages, and no Live badges', () => {
    const { container } = render(<HowItWorksSection />);

    const section = container.querySelector('#how-it-works');
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText('How It Works')).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent(/How proof gets built\.\s*Three stages\. One verified record\./i);

    const stageHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(stageHeadings.map((h) => h.textContent?.trim())).toEqual([
      'Demonstrate',
      'Verify',
      'Get Discovered',
    ]);

    expect(within(section as HTMLElement).queryByText('Live')).not.toBeInTheDocument();
  });

  it('presents accurate task types, two-path evaluation, retake-window finalization, visibility rules, and discovery filters', () => {
    render(<HowItWorksSection />);

    // Stage 01 — Demonstrate
    expect(screen.getAllByText('MULTIPLE_CHOICE').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('SHORT_ANSWER').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PRACTICAL_TEXT').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/does not verify the skill/i)).toBeInTheDocument();

    // Stage 02 — Verify
    expect(screen.getByText('AUTO_GRADED')).toBeInTheDocument();
    expect(screen.getByText('ADMIN_EVALUATED')).toBeInTheDocument();
    expect(screen.getByText(/Objective MCQ assessments can receive automated scoring/i)).toBeInTheDocument();
    expect(screen.getByText(/Evaluated using administrator rubrics/i)).toBeInTheDocument();
    expect(screen.getByText('Retake window closed')).toBeInTheDocument();
    expect(screen.getByText('Eligible passing evidence')).toBeInTheDocument();
    expect(screen.getByText(/Not every submission passes/i)).toBeInTheDocument();

    // Stage 03 — Get Discovered
    const visibilityGroup = screen.getByRole('group', {
      name: /Illustrative profile visibility and employer discovery filters cue/i,
    });
    expect(within(visibilityGroup).getByText('PUBLIC')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('EMPLOYERS_ONLY')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('PRIVATE')).toBeInTheDocument();
    expect(within(visibilityGroup).getAllByText('Eligible')).toHaveLength(2);
    expect(within(visibilityGroup).getByText('Excluded')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('Skills')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('Difficulty')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('Experience')).toBeInTheDocument();
    expect(within(visibilityGroup).getByText('Availability')).toBeInTheDocument();
    expect(screen.getByText(/no guarantee of interviews or hiring/i)).toBeInTheDocument();
  });

  it('keeps HowItWorksSection visible when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);

    const { container } = render(<HowItWorksSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });

  it('keeps HowItWorksSection visible when prefers-reduced-motion is reduce even with IntersectionObserver', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );

    const { container } = render(<HowItWorksSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });
});

describe('MarketplaceSection — Editorial Milestone 3B', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders shared intro, both anchor ids, exact labels, headlines, bridge, and illustrative preview labels', () => {
    const { container } = render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );

    expect(screen.getByText('Two Sides · One Verified Record')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /One passport\.\s*Two clear paths\./i }),
    ).toBeInTheDocument();

    const candidates = container.querySelector('#for-candidates');
    const employers = container.querySelector('#for-employers');
    expect(candidates).not.toBeNull();
    expect(employers).not.toBeNull();

    expect(within(candidates as HTMLElement).getByText('For Candidates')).toBeInTheDocument();
    expect(
      within(candidates as HTMLElement).getByRole('heading', {
        level: 3,
        name: /Turn practical work into portable proof\./i,
      }),
    ).toBeInTheDocument();

    expect(within(employers as HTMLElement).getByText('For Employers')).toBeInTheDocument();
    expect(
      within(employers as HTMLElement).getByRole('heading', {
        level: 3,
        name: /Evaluate evidence before the first call\./i,
      }),
    ).toBeInTheDocument();

    expect(screen.getByText('Shared Skill Passport Boundary')).toBeInTheDocument();
    expect(
      screen.getAllByText('Illustrative preview · Not live candidate data').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('presents accurate candidate, boundary, and employer rules without unsupported claims', () => {
    const { container } = render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );

    const text = container.textContent ?? '';

    // Accurate candidate profile, task types, evaluation paths, and visibility
    expect(screen.getAllByText('MULTIPLE_CHOICE').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('SHORT_ANSWER').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PRACTICAL_TEXT').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('AUTO_GRADED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ADMIN_EVALUATED').length).toBeGreaterThanOrEqual(1);
    expect(text).toMatch(/automatically scored/i);
    expect(text).toMatch(/administrator rubric evaluation/i);
    expect(text).toMatch(/retake-window finalization/i);

    expect(screen.getAllByText('PUBLIC').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('EMPLOYERS_ONLY').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PRIVATE').length).toBeGreaterThanOrEqual(1);

    // Accurate bridge & employer explanations
    expect(text).toMatch(/inactive accounts/i);
    expect(text).toMatch(/profileless accounts/i);
    expect(text).toMatch(/open retake windows/i);
    expect(text).toMatch(/personal, employer-owned shortlist/i);
    expect(text).toMatch(/final scores, passing thresholds/i);

    // No unsupported product claims
    expect(text).not.toMatch(/AI grading|AI-graded|AI evaluation/i);
    expect(text).not.toMatch(/guaranteed hiring|guaranteed interview/i);
    expect(text).not.toMatch(/direct messaging|message candidates|chat with/i);
    expect(text).not.toMatch(/live activity|real-time feed|ranking/i);
    expect(text).not.toMatch(/team workspace|multiple seats|organization account/i);
    expect(text).not.toMatch(/Register Employer Workspace/i);
  });

  it('links candidate and employer CTAs to /register and /login', () => {
    const { container } = render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );

    const candidates = within(container.querySelector('#for-candidates') as HTMLElement);
    expect(candidates.getByRole('link', { name: /Create Candidate Account/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(candidates.getByRole('link', { name: /^Sign In$/i })).toHaveAttribute('href', '/login');

    const employers = within(container.querySelector('#for-employers') as HTMLElement);
    expect(employers.getByRole('link', { name: /Create Employer Account/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(employers.getByRole('link', { name: /^Sign In$/i })).toHaveAttribute('href', '/login');
  });

  it('updates candidate visibility note, employer ALL/ANY match note, and shortlist aria-pressed state', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );

    // Candidate visibility selector
    const visibilityGroup = screen.getByRole('group', {
      name: /Preview profile visibility setting/i,
    });
    const publicBtn = within(visibilityGroup).getByRole('button', { name: 'PUBLIC' });
    const employersOnlyBtn = within(visibilityGroup).getByRole('button', {
      name: 'EMPLOYERS_ONLY',
    });
    const privateBtn = within(visibilityGroup).getByRole('button', { name: 'PRIVATE' });

    expect(employersOnlyBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(privateBtn);
    expect(privateBtn).toHaveAttribute('aria-pressed', 'true');
    expect(employersOnlyBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/unavailable to add to new employer shortlists/i)).toBeInTheDocument();

    await user.click(publicBtn);
    expect(publicBtn).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText(/sanitized read-only Skill Passport inspection by signed-in employers/i),
    ).toBeInTheDocument();

    // Employer ALL / ANY selector
    const matchGroup = screen.getByRole('group', { name: /Verified skill match mode/i });
    const allBtn = within(matchGroup).getByRole('button', { name: 'ALL' });
    const anyBtn = within(matchGroup).getByRole('button', { name: 'ANY' });

    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/evidence for every selected skill/i)).toBeInTheDocument();

    await user.click(anyBtn);
    expect(anyBtn).toHaveAttribute('aria-pressed', 'true');
    expect(allBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/evidence for at least one selected skill/i)).toBeInTheDocument();

    // Employer shortlist bookmark toggle
    const mayaSavedBtn = screen.getByRole('button', {
      name: /Remove Maya Patel from illustrative shortlist/i,
    });
    expect(mayaSavedBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(mayaSavedBtn);
    expect(
      screen.getByRole('button', { name: /Save Maya Patel to illustrative shortlist/i }),
    ).toHaveAttribute('aria-pressed', 'false');

    const davidSaveBtn = screen.getByRole('button', {
      name: /Save David Okafor to illustrative shortlist/i,
    });
    expect(davidSaveBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(davidSaveBtn);
    expect(
      screen.getByRole('button', { name: /Remove David Okafor from illustrative shortlist/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps MarketplaceSection visible when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);

    const { container } = render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });

  it('keeps MarketplaceSection visible when prefers-reduced-motion is reduce even with IntersectionObserver', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );

    const { container } = render(
      <MemoryRouter>
        <MarketplaceSection />
      </MemoryRouter>,
    );
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });
});

describe('TrustSection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('presents the binary status model, evaluation paths, retake-window gate, and employer boundaries honestly', () => {
    render(<TrustSection />);

    const section = document.getElementById('trust');
    expect(section).toBeInTheDocument();
    expect(section).toHaveAttribute('aria-labelledby', 'trust-heading');

    expect(
      screen.getByRole('heading', { level: 2, name: /Clear rules\. Nothing implied\./i }),
    ).toBeInTheDocument();

    expect(screen.getAllByText('SELF_REPORTED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('VERIFIED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('AUTO_GRADED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ADMIN_EVALUATED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('WITHHELD_RETAKES_OPEN')).toBeInTheDocument();
    expect(screen.getByText('Employer Passport Policy Matrix')).toBeInTheDocument();
    expect(screen.getByText(/Illustrative policy summary/i)).toBeInTheDocument();
    expect(screen.getByText('No AI grading')).toBeInTheDocument();
    expect(screen.getByText('No guaranteed interviews or hiring')).toBeInTheDocument();

    // Ensure removed / unsupported legacy claims do not reappear
    expect(screen.queryByText(/Skills Supported by Evidence/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Formally Verified Skills/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/walkthroughs/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/assessment artifacts/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/instant verification/i)).not.toBeInTheDocument();
  });

  it('keeps TrustSection visible when prefers-reduced-motion is reduce', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );

    const { container } = render(<TrustSection />);
    const revealNodes = container.querySelectorAll('[data-revealed]');
    expect(revealNodes.length).toBeGreaterThan(0);

    for (const node of Array.from(revealNodes)) {
      expect(node).toHaveAttribute('data-revealed', 'true');
    }
  });
});

describe('FinalCtaSection', () => {
  it('renders Candidate and Employer registration CTAs and shared-registration note for guests', () => {
    render(
      <MemoryRouter>
        <FinalCtaSection
          isAuthenticated={false}
          primaryHref="/register"
          primaryLabel="Build Your Skill Passport"
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: /Make your skills impossible to overlook\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Build Your Skill Passport/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: /Discover Verified Talent/i })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/login');
    expect(screen.getByText(/Shared registration/i)).toBeInTheDocument();
  });

  it('renders workspace CTA for authenticated users', () => {
    render(
      <MemoryRouter>
        <FinalCtaSection
          isAuthenticated
          primaryHref="/candidate/dashboard"
          primaryLabel="Open Your Workspace"
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Open Your Workspace/i })).toHaveAttribute(
      'href',
      '/candidate/dashboard',
    );
  });
});

describe('PublicFooter', () => {
  it('renders three accessible navigation groups with only real anchors and routes', () => {
    render(
      <MemoryRouter>
        <PublicFooter />
      </MemoryRouter>,
    );

    const exploreNav = screen.getByRole('navigation', { name: 'Homepage sections' });
    const candidateNav = screen.getByRole('navigation', { name: 'Candidate links' });
    const employerNav = screen.getByRole('navigation', { name: 'Employer links' });

    expect(within(exploreNav).getByRole('link', { name: 'The Problem' })).toHaveAttribute(
      'href',
      '#the-problem',
    );
    expect(within(exploreNav).getByRole('link', { name: 'The Solution' })).toHaveAttribute(
      'href',
      '#the-solution',
    );
    expect(within(exploreNav).getByRole('link', { name: 'How It Works' })).toHaveAttribute(
      'href',
      '#how-it-works',
    );
    expect(within(exploreNav).getByRole('link', { name: 'Trust & Verification' })).toHaveAttribute(
      'href',
      '#trust',
    );

    expect(within(candidateNav).getByRole('link', { name: 'For Candidates' })).toHaveAttribute(
      'href',
      '#for-candidates',
    );
    expect(within(candidateNav).getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(employerNav).getByRole('link', { name: 'For Employers' })).toHaveAttribute(
      'href',
      '#for-employers',
    );
    expect(within(employerNav).getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login',
    );

    expect(screen.getByRole('link', { name: 'Back to top' })).toHaveAttribute('href', '#top');
    expect(screen.queryByRole('link', { name: /Privacy|Terms|Twitter|LinkedIn|GitHub/i })).not.toBeInTheDocument();
  });
});

describe('PublicNavbar interactions & accessibility', () => {
  it('supports Escape dismissal with focus restoration and backdrop click dismissal', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <AuthContext.Provider value={makeAuthContext()}>
          <MemoryRouter>
            <PublicNavbar />
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>,
    );

    const openBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(openBtn).toHaveAttribute('aria-controls', 'public-mobile-menu');
    expect(openBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(openBtn);
    const closeBtn = screen.getByRole('button', { name: 'Close navigation menu' });
    expect(closeBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveFocus();

    // Backdrop dismissal
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const backdrop = document.querySelector('[aria-hidden="true"].fixed');
    expect(backdrop).toBeInTheDocument();
    await user.click(backdrop!);
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).not.toBeInTheDocument();
  });
});

