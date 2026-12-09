import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTokens } from '../../auth/tokenStorage';
import { CandidateProfilePage } from '../pages/CandidateProfilePage';
import type {
  CandidateProfile,
  CandidateSkill,
  Certification,
  Education,
  SkillCatalogItem,
  WorkExperience,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('CandidateProfilePage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const baseProfile: CandidateProfile = {
    id: 'prof-1',
    first_name: 'Alice',
    last_name: 'Builder',
    email: 'alice@example.com',
    headline: 'Backend Developer',
    bio: 'Passionate about Python.',
    location: 'Remote',
    visibility: 'PUBLIC',
    years_of_experience: 3,
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    github_url: '',
    linkedin_url: '',
    portfolio_url: '',
    created_at: '2026-12-06T00:00:00Z',
    updated_at: '2026-12-06T00:00:00Z',
  };

  const catalog: SkillCatalogItem[] = [
    { id: 'skill-1', name: 'Python', category: 'Backend', description: '' },
  ];

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockInitialLoad(overrides?: {
    educations?: Education[];
    experiences?: WorkExperience[];
    skills?: CandidateSkill[];
    certifications?: Certification[];
  }) {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/candidate/profile/') && method === 'GET') {
        return jsonResponse(baseProfile);
      }
      if (url.endsWith('/v1/candidate/educations/') && method === 'GET') {
        return jsonResponse(overrides?.educations ?? []);
      }
      if (url.endsWith('/v1/candidate/experiences/') && method === 'GET') {
        return jsonResponse(overrides?.experiences ?? []);
      }
      if (url.endsWith('/v1/candidate/skills/') && method === 'GET') {
        return jsonResponse(overrides?.skills ?? []);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse(catalog);
      }
      if (url.endsWith('/v1/candidate/certifications/') && method === 'GET') {
        return jsonResponse(overrides?.certifications ?? []);
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });
  }

  it('shows loading state, renders error state when initial load fails, and retries cleanly', async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (shouldFail) {
        return jsonResponse({ detail: 'Server error' }, 500);
      }
      if (url.endsWith('/v1/candidate/profile/')) {
        return jsonResponse(baseProfile);
      }
      if (url.endsWith('/v1/skills/')) {
        return jsonResponse(catalog);
      }
      return jsonResponse([]);
    });

    render(<CandidateProfilePage />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading candidate profile...');
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error');

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Alice Builder')).toBeInTheDocument();
  });

  it('renders empty states and supports profile editing including visibility controls', async () => {
    const user = userEvent.setup();
    mockInitialLoad();

    fetchMock.mockImplementationOnce(async () => jsonResponse(baseProfile));
    // Re-stub with full handler supporting PATCH
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.endsWith('/v1/candidate/profile/') && method === 'GET') {
        return jsonResponse(baseProfile);
      }
      if (url.endsWith('/v1/candidate/profile/') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ ...baseProfile, ...body });
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse(catalog);
      }
      return jsonResponse([]);
    });

    render(<CandidateProfilePage />);

    expect(await screen.findByText('Alice Builder')).toBeInTheDocument();
    expect(screen.getByText('No education records added yet.')).toBeInTheDocument();
    expect(screen.getByText('No work experience records added yet.')).toBeInTheDocument();
    expect(screen.getByText('No skills added yet.')).toBeInTheDocument();
    expect(screen.getByText('No certifications added yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const headlineInput = screen.getByLabelText('Headline');
    await user.clear(headlineInput);
    await user.type(headlineInput, 'Staff Python Engineer');
    await user.selectOptions(screen.getByLabelText('Profile visibility'), 'EMPLOYERS_ONLY');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Candidate profile updated.')).toBeInTheDocument();
    expect(screen.getByText('Staff Python Engineer')).toBeInTheDocument();
    expect(screen.getAllByText('Visibility: Employers Only').length).toBeGreaterThanOrEqual(1);
  });

  it('supports education, experience, skills, and certification CRUD with validation', async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/candidate/profile/')) {
        return jsonResponse(baseProfile);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse(catalog);
      }
      if (url.endsWith('/v1/candidate/educations/') && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ id: 'edu-1', ...body }, 201);
      }
      if (url.endsWith('/v1/candidate/educations/edu-1/') && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/v1/candidate/experiences/') && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ id: 'exp-1', ...body }, 201);
      }
      if (url.endsWith('/v1/candidate/skills/') && method === 'POST') {
        return jsonResponse(
          {
            id: 'cs-1',
            skill: catalog[0],
            proficiency_level: 'ADVANCED',
            years_of_experience: '3.0',
            is_verified: false,
          },
          201,
        );
      }
      if (url.endsWith('/v1/candidate/certifications/') && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ id: 'cert-1', ...body }, 201);
      }
      return jsonResponse([]);
    });

    render(<CandidateProfilePage />);
    await screen.findByText('Alice Builder');

    // Education validation & create + delete
    await user.click(screen.getByRole('button', { name: 'Add education' }));
    await user.click(screen.getByRole('button', { name: 'Save education' }));
    expect(screen.getByText('Institution, degree, and start date are required.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Institution'), 'State University');
    await user.type(screen.getByLabelText('Degree'), 'BSc CS');
    await user.type(screen.getByLabelText('Start date'), '2022-09-01');
    await user.click(screen.getByLabelText('Ongoing education'));
    await user.click(screen.getByRole('button', { name: 'Save education' }));

    expect(await screen.findByText('State University')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('State University')).not.toBeInTheDocument());

    // Experience create
    await user.click(screen.getByRole('button', { name: 'Add experience' }));
    await user.type(screen.getByLabelText('Company'), 'TechCo');
    await user.type(screen.getByLabelText('Position'), 'Backend Dev');
    await user.type(screen.getByLabelText('Start date'), '2024-01-01');
    await user.click(screen.getByLabelText('I currently work here'));
    await user.click(screen.getByRole('button', { name: 'Save experience' }));
    expect(await screen.findByText('TechCo')).toBeInTheDocument();

    // Skills add (verifies Self-reported badge and absence of canonical skill creation UI)
    expect(screen.queryByRole('button', { name: 'New catalog skill' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Skill'), 'skill-1');
    await user.selectOptions(screen.getByLabelText('Proficiency'), 'ADVANCED');
    await user.click(screen.getByRole('button', { name: 'Add skill' }));
    expect(await screen.findByText('Self-reported')).toBeInTheDocument();

    // Certification validation & create
    await user.click(screen.getByRole('button', { name: 'Add certification' }));
    await user.type(screen.getByLabelText('Certification name'), 'AWS SAA');
    await user.type(screen.getByLabelText('Issuing organization'), 'AWS');
    await user.type(screen.getByLabelText('Issue date'), '2025-05-01');
    await user.type(screen.getByLabelText('Expiration date (optional)'), '2024-01-01');
    await user.click(screen.getByRole('button', { name: 'Save certification' }));
    expect(
      screen.getByText('Expiration date cannot be earlier than issue date.'),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Expiration date (optional)'));
    await user.type(screen.getByLabelText('Expiration date (optional)'), '2028-05-01');
    await user.click(screen.getByRole('button', { name: 'Save certification' }));
    expect(await screen.findByText('AWS SAA')).toBeInTheDocument();
  }, 15000);
});
