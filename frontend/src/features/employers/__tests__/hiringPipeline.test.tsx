import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type {
  EmployerCandidate,
  EmployerPipelineAuditRecord,
  EmployerPipelineRecord,
  EmployerPipelineSearchResponse,
  EmployerRecruiterNoteRecord,
} from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emptyResponse(status = 204): Response {
  return new Response(null, { status });
}

describe('Employer Hiring Pipeline Page & RBAC', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const employerUser: AuthUser = {
    id: 'emp-1',
    email: 'grace@skilltojob.dev',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const candidateUser: AuthUser = {
    id: 'cand-auth-1',
    email: 'ada@skilltojob.dev',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const adminUser: AuthUser = {
    id: 'admin-1',
    email: 'alan@skilltojob.dev',
    first_name: 'Alan',
    last_name: 'Turing',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const candidateAda: EmployerCandidate = {
    id: 'cand-1',
    profile_id: 'prof-1',
    first_name: 'Ada',
    last_name: 'Lovelace',
    headline: 'Distributed Systems Engineer',
    location: 'London, UK',
    availability_status: 'OPEN_TO_OPPORTUNITIES',
    years_of_experience: 6,
    verified_skills_count: 2,
    total_evidence_count: 3,
    verified_skills: [],
    github_url: 'https://github.com/adalovelace',
    linkedin_url: '',
    portfolio_url: '',
    is_shortlisted: true,
  };

  const candidateKatherine: EmployerCandidate = {
    id: 'cand-2',
    profile_id: 'prof-2',
    first_name: 'Katherine',
    last_name: 'Johnson',
    headline: 'Staff Platform Engineer',
    location: 'Hampton, VA',
    availability_status: 'ACTIVELY_LOOKING',
    years_of_experience: 8,
    verified_skills_count: 3,
    total_evidence_count: 4,
    verified_skills: [],
    github_url: '',
    linkedin_url: 'https://linkedin.com/in/katherine',
    portfolio_url: '',
    is_shortlisted: true,
  };

  const baseShortlistedRecord: EmployerPipelineRecord = {
    id: 'pipe-1',
    employer_id: 'emp-1',
    candidate_id: 'cand-1',
    stage: 'SHORTLISTED',
    decision: null,
    decision_reason: null,
    decision_at: null,
    stage_updated_at: '2026-12-08T10:00:00Z',
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    candidate_summary: candidateAda,
    notes_count: 1,
    is_shortlisted: true,
  };

  const baseHiredRecord: EmployerPipelineRecord = {
    id: 'pipe-2',
    employer_id: 'emp-1',
    candidate_id: 'cand-2',
    stage: 'HIRED',
    decision: 'HIRED',
    decision_reason: 'Accepted principal staff offer.',
    decision_at: '2026-12-09T15:00:00Z',
    stage_updated_at: '2026-12-09T15:00:00Z',
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-09T15:00:00Z',
    candidate_summary: candidateKatherine,
    notes_count: 0,
    is_shortlisted: true,
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTokens();
  });

  function renderApp(initialEntries: string[]) {
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  function createPipelineListResponse(
    results: EmployerPipelineRecord[],
    page = 1,
    totalPages = 1,
    count = results.length,
  ): EmployerPipelineSearchResponse {
    return {
      count,
      page,
      page_size: 10,
      total_pages: totalPages,
      results,
    };
  }

  it('1: shows Hiring Pipeline link in desktop & mobile nav for EMPLOYER and blocks unauthenticated/CANDIDATE/ADMIN access', async () => {
    const user = userEvent.setup();

    // Unauthenticated redirect
    const unauthRender = renderApp(['/employer/pipeline']);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    unauthRender.unmount();

    // EMPLOYER desktop & mobile navigation
    setTokens({ access: 'emp-token', refresh: 'emp-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/pipeline/')) {
        return jsonResponse(createPipelineListResponse([]));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const empRender = renderApp(['/employer/pipeline']);
    const desktopNav = await screen.findByRole('navigation', { name: 'Workspace navigation' });
    expect(within(desktopNav).getByRole('link', { name: 'Hiring Pipeline' })).toHaveAttribute(
      'href',
      '/employer/pipeline',
    );

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile workspace navigation' });
    expect(within(mobileNav).getByRole('link', { name: 'Hiring Pipeline' })).toHaveAttribute(
      'href',
      '/employer/pipeline',
    );
    empRender.unmount();

    // CANDIDATE unauthorized + link hidden
    setTokens({ access: 'cand-token', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(candidateUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const candRender = renderApp(['/employer/pipeline']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      screen.getByText('Your current role (CANDIDATE) does not have permission to view this page.'),
    ).toBeInTheDocument();
    const candNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(candNav).queryByRole('link', { name: 'Hiring Pipeline' })).not.toBeInTheDocument();
    candRender.unmount();

    // ADMIN unauthorized + link hidden
    setTokens({ access: 'admin-token', refresh: 'admin-refresh' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(adminUser);
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    const adminRender = renderApp(['/employer/pipeline']);
    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      screen.getByText('Your current role (ADMIN) does not have permission to view this page.'),
    ).toBeInTheDocument();
    const adminNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(adminNav).queryByRole('link', { name: 'Hiring Pipeline' })).not.toBeInTheDocument();
    adminRender.unmount();
  });

  it('2: renders loading, error/retry, empty state, stage filtering, keyword search, and pagination', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-token', refresh: 'emp-refresh' });

    let resolveInitial!: (res: Response) => void;
    const pendingInitial = new Promise<Response>((resolve) => {
      resolveInitial = resolve;
    });
    let listCallCount = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);
      if (url.includes('/v1/employer/pipeline/')) {
        listCallCount += 1;
        if (listCallCount === 1) return pendingInitial;
        if (url.includes('stage=SCREENING')) {
          return jsonResponse(createPipelineListResponse([]));
        }
        if (url.includes('q=Katherine')) {
          return jsonResponse(createPipelineListResponse([baseHiredRecord]));
        }
        if (url.includes('page=2')) {
          return jsonResponse(createPipelineListResponse([baseHiredRecord], 2, 2, 2));
        }
        return jsonResponse(createPipelineListResponse([baseShortlistedRecord], 1, 2, 2));
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/pipeline']);

    expect(await screen.findByRole('status', { name: 'Loading hiring pipeline' })).toBeInTheDocument();

    // API failure -> Retry -> Loaded page 1
    resolveInitial(jsonResponse({ detail: 'Pipeline service unavailable' }, 500));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pipeline service unavailable');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2 (2 pipeline records)')).toBeInTheDocument();

    // Pagination to page 2
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2 (2 pipeline records)')).toBeInTheDocument();

    // Back to page 1
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();

    // Keyword search
    await user.type(screen.getByPlaceholderText('Search candidates...'), 'Katherine');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByRole('heading', { name: 'Katherine Johnson' })).toBeInTheDocument();

    // Stage filter returning empty state
    await user.click(screen.getByRole('button', { name: 'Screening' }));
    expect(
      await screen.findByRole('heading', { name: 'No candidates in this pipeline stage' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Talent Discovery' })).toHaveAttribute(
      'href',
      '/employer/talent',
    );
  });

  it('3: enforces stage transition dropdown options, handles inline stage errors, updates stage, and displays immutable terminal state', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-token', refresh: 'emp-refresh' });

    let adaRecord: EmployerPipelineRecord = { ...baseShortlistedRecord };
    let auditList: EmployerPipelineAuditRecord[] = [
      {
        id: 'audit-1',
        pipeline_id: 'pipe-1',
        employer_id: 'emp-1',
        candidate_id: 'cand-1',
        from_stage: null,
        to_stage: 'SHORTLISTED',
        decision: null,
        decision_reason: null,
        recorded_at: '2026-12-08T10:00:00Z',
      },
    ];
    let stagePatchAttempts = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);

      if (url.endsWith('/v1/employer/pipeline/') && method === 'GET') {
        return jsonResponse(createPipelineListResponse([adaRecord, baseHiredRecord]));
      }

      if (url.endsWith('/v1/employer/pipeline/cand-1/') && method === 'GET') {
        return jsonResponse(adaRecord);
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/history/') && method === 'GET') {
        return jsonResponse({ count: auditList.length, results: auditList });
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/') && method === 'GET') {
        return jsonResponse({ count: 0, results: [] });
      }

      if (url.endsWith('/v1/employer/pipeline/cand-1/stage/') && method === 'PATCH') {
        stagePatchAttempts += 1;
        if (stagePatchAttempts === 1) {
          return jsonResponse({ detail: 'Invalid stage transition.' }, 400);
        }
        const payload = JSON.parse(String(init?.body ?? '{}')) as {
          stage: EmployerPipelineRecord['stage'];
          decision_reason?: string;
        };
        const previousStage = adaRecord.stage;
        adaRecord = {
          ...adaRecord,
          stage: payload.stage,
          decision_reason: payload.decision_reason ?? null,
          decision: payload.stage === 'HIRED' || payload.stage === 'REJECTED' ? payload.stage : null,
          stage_updated_at: '2026-12-09T11:00:00Z',
          updated_at: '2026-12-09T11:00:00Z',
        };
        auditList = [
          {
            id: `audit-${auditList.length + 1}`,
            pipeline_id: 'pipe-1',
            employer_id: 'emp-1',
            candidate_id: 'cand-1',
            from_stage: previousStage,
            to_stage: payload.stage,
            decision: adaRecord.decision,
            decision_reason: adaRecord.decision_reason,
            recorded_at: '2026-12-09T11:00:00Z',
          },
          ...auditList,
        ];
        return jsonResponse(adaRecord);
      }

      if (url.endsWith('/v1/employer/pipeline/cand-2/') && method === 'GET') {
        return jsonResponse(baseHiredRecord);
      }
      if (url.endsWith('/v1/employer/pipeline/cand-2/history/') && method === 'GET') {
        return jsonResponse({
          count: 1,
          results: [
            {
              id: 'audit-hired',
              pipeline_id: 'pipe-2',
              employer_id: 'emp-1',
              candidate_id: 'cand-2',
              from_stage: 'OFFER',
              to_stage: 'HIRED',
              decision: 'HIRED',
              decision_reason: 'Accepted principal staff offer.',
              recorded_at: '2026-12-09T15:00:00Z',
            },
          ],
        });
      }
      if (url.endsWith('/v1/employer/pipeline/cand-2/notes/') && method === 'GET') {
        return jsonResponse({ count: 0, results: [] });
      }

      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/pipeline']);

    // Open Ada Lovelace (SHORTLISTED) drawer
    const adaCard = (await screen.findByRole('heading', { name: 'Ada Lovelace' })).closest(
      'div.rounded-\\[var\\(--radius-card\\)\\], article, div',
    );
    expect(adaCard).toBeTruthy();

    const manageButtons = await screen.findAllByRole('button', { name: 'Manage Stage & Notes' });
    await user.click(manageButtons[0]);

    const stageSelect = (await screen.findByLabelText('Hiring Stage')) as HTMLSelectElement;
    const optionValues = Array.from(stageSelect.options).map((opt) => opt.value);
    expect(optionValues).toEqual(['SHORTLISTED', 'SCREENING', 'REJECTED']);
    expect(optionValues).not.toContain('HIRED');
    expect(optionValues).not.toContain('INTERVIEW');
    expect(optionValues).not.toContain('OFFER');

    // First stage update returns 400 -> inline stageUpdateError without wiping out drawer
    await user.selectOptions(stageSelect, 'SCREENING');
    await user.type(screen.getByLabelText('Decision / Reason Note'), 'Strong system design exercise');
    await user.click(screen.getByRole('button', { name: 'Save Stage & Decision' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid stage transition.');
    expect(screen.getByText('Stage History Audit Log')).toBeInTheDocument();

    // Second stage update succeeds -> stage advances to SCREENING and audit log updates
    await user.click(screen.getByRole('button', { name: 'Save Stage & Decision' }));

    await waitFor(() => {
      const updatedOptions = Array.from(
        (screen.getByLabelText('Hiring Stage') as HTMLSelectElement).options,
      ).map((opt) => opt.value);
      expect(updatedOptions).toEqual(['SCREENING', 'INTERVIEW', 'REJECTED']);
    });
    expect(screen.getByText(/SHORTLISTED ➔/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '✕ Close' }));

    // Open Katherine Johnson (HIRED terminal state) drawer
    const updatedManageButtons = screen.getAllByRole('button', { name: 'Manage Stage & Notes' });
    await user.click(updatedManageButtons[1]);

    expect(await screen.findByText('Terminal State Reached')).toBeInTheDocument();
    expect(
      screen.getByText(/Terminal decisions cannot be changed\./i),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Hiring Stage')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Stage & Decision' })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Accepted principal staff offer\./).length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it('4: supports recruiter note CRUD and shows inline note errors without wiping out the drawer', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'emp-token', refresh: 'emp-refresh' });

    let notes: EmployerRecruiterNoteRecord[] = [
      {
        id: 'note-1',
        employer_id: 'emp-1',
        candidate_id: 'cand-1',
        content: 'Initial portfolio review completed.',
        created_at: '2026-12-08T10:30:00Z',
        updated_at: '2026-12-08T10:30:00Z',
      },
    ];
    let createNoteAttempts = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/v1/auth/me/')) return jsonResponse(employerUser);

      if (url.endsWith('/v1/employer/pipeline/') && method === 'GET') {
        return jsonResponse(
          createPipelineListResponse([{ ...baseShortlistedRecord, notes_count: notes.length }]),
        );
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/') && method === 'GET') {
        return jsonResponse({ ...baseShortlistedRecord, notes_count: notes.length });
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/history/') && method === 'GET') {
        return jsonResponse({ count: 0, results: [] });
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/') && method === 'GET') {
        return jsonResponse({ count: notes.length, results: notes });
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/') && method === 'POST') {
        createNoteAttempts += 1;
        if (createNoteAttempts === 1) {
          return jsonResponse({ detail: 'Note content exceeds allowed policy.' }, 400);
        }
        const payload = JSON.parse(String(init?.body ?? '{}')) as { content: string };
        const created: EmployerRecruiterNoteRecord = {
          id: 'note-2',
          employer_id: 'emp-1',
          candidate_id: 'cand-1',
          content: payload.content,
          created_at: '2026-12-08T12:00:00Z',
          updated_at: '2026-12-08T12:00:00Z',
        };
        notes = [created, ...notes];
        return jsonResponse(created, 201);
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/note-2/') && method === 'PATCH') {
        const payload = JSON.parse(String(init?.body ?? '{}')) as { content: string };
        notes = notes.map((n) => (n.id === 'note-2' ? { ...n, content: payload.content } : n));
        return jsonResponse(notes.find((n) => n.id === 'note-2'));
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/note-2/') && method === 'DELETE') {
        notes = notes.filter((n) => n.id !== 'note-2');
        return emptyResponse(204);
      }
      if (url.endsWith('/v1/employer/pipeline/cand-1/notes/note-1/') && method === 'DELETE') {
        return jsonResponse({ detail: 'Unable to delete archived note.' }, 500);
      }

      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/employer/pipeline']);

    await user.click(await screen.findByRole('button', { name: 'Manage Stage & Notes' }));
    expect(await screen.findByText('Initial portfolio review completed.')).toBeInTheDocument();

    // Create note failure -> inline noteError keeps existing notes & stage controls intact
    const newNoteInput = screen.getByLabelText('New private recruiter note');
    await user.type(newNoteInput, 'Schedule technical debrief');
    await user.click(screen.getByRole('button', { name: 'Add Note' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Note content exceeds allowed policy.',
    );
    expect(screen.getByText('Initial portfolio review completed.')).toBeInTheDocument();
    expect(screen.getByLabelText('Hiring Stage')).toBeInTheDocument();

    // Retry create succeeds
    await user.click(screen.getByRole('button', { name: 'Add Note' }));
    expect(await screen.findByText('Schedule technical debrief')).toBeInTheDocument();
    expect(newNoteInput).toHaveValue('');

    // Edit newly created note
    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    await user.click(editButtons[0]);
    const editInput = screen.getByLabelText('Edit private recruiter note');
    await user.clear(editInput);
    await user.type(editInput, 'Confirmed panel availability');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Confirmed panel availability')).toBeInTheDocument();
    expect(screen.queryByText('Schedule technical debrief')).not.toBeInTheDocument();

    // Delete newly created note succeeds
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    await user.click(deleteButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('Confirmed panel availability')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Initial portfolio review completed.')).toBeInTheDocument();

    // Delete failure on note-1 displays inline error and preserves note-1
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to delete archived note.');
    expect(screen.getByText('Initial portfolio review completed.')).toBeInTheDocument();
    expect(screen.getByText('Stage History Audit Log')).toBeInTheDocument();
  });
});
