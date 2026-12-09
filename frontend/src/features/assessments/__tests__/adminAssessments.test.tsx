import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { AdminAssessmentDetail, AdminAssessmentSummary } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Admin Assessment Management & Route Protection', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const candidateUser: AuthUser = {
    id: 'cand-1',
    email: 'cand@example.com',
    first_name: 'Carl',
    last_name: 'Candidate',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  const adminUser: AuthUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    first_name: 'Ada',
    last_name: 'Admin',
    role: 'ADMIN',
    is_active: true,
    date_joined: '2026-12-07T00:00:00Z',
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prevents candidate access to admin assessment management route', async () => {
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/assessments']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('allows admin to create an assessment, add a task, and publish it', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    let assessmentsList: AdminAssessmentSummary[] = [];
    let currentDetail: AdminAssessmentDetail | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/') && method === 'GET') {
        return jsonResponse(adminUser);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse([
          { id: 'skill-1', name: 'Django', category: 'Backend', description: '' },
        ]);
      }
      if (
        url.includes('/v1/admin/assessments/') &&
        method === 'GET' &&
        !url.endsWith('/assess-99/')
      ) {
        return jsonResponse({
          count: assessmentsList.length,
          next: null,
          previous: null,
          results: assessmentsList,
        });
      }
      if (url.endsWith('/v1/admin/assessments/') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { title: string; description: string };
        currentDetail = {
          id: 'assess-99',
          title: body.title,
          slug: 'django-security-audit',
          description: body.description,
          instructions: '',
          skills: [{ id: 'skill-1', name: 'Django', category: 'Backend' }],
          difficulty: 'INTERMEDIATE',
          duration_minutes: 30,
          max_attempts: 3,
          passing_score: 70,
          status: 'DRAFT',
          task_count: 0,
          attempt_count: 0,
          published_at: null,
          archived_at: null,
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
          tasks: [],
        };
        assessmentsList = [currentDetail];
        return jsonResponse(currentDetail, 201);
      }
      if (url.endsWith('/v1/admin/assessments/assess-99/') && method === 'GET') {
        return jsonResponse(currentDetail);
      }
      if (url.endsWith('/v1/admin/assessments/assess-99/tasks/') && method === 'POST') {
        const taskBody = JSON.parse(String(init?.body)) as {
          title: string;
          prompt: string;
          task_type: 'PRACTICAL_TEXT';
          order: number;
          points: number;
        };
        const createdTask = {
          id: 'task-99',
          assessment: 'assess-99',
          title: taskBody.title,
          prompt: taskBody.prompt,
          task_type: taskBody.task_type,
          order: taskBody.order,
          points: taskBody.points,
          config: {},
          criteria: [],
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        };
        if (currentDetail) {
          currentDetail = {
            ...currentDetail,
            task_count: 1,
            tasks: [createdTask],
          };
          assessmentsList = [currentDetail];
        }
        return jsonResponse(createdTask, 201);
      }
      if (url.endsWith('/v1/admin/assessments/assess-99/publish/') && method === 'POST') {
        if (currentDetail) {
          currentDetail = {
            ...currentDetail,
            status: 'PUBLISHED',
            published_at: '2026-12-07T01:00:00Z',
          };
          assessmentsList = [currentDetail];
        }
        return jsonResponse(currentDetail);
      }

      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/assessments']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Manage Assessments' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Title'), 'Django Security Audit');
    await user.type(
      screen.getByLabelText('Description'),
      'Verify permission boundaries and serializer validation.',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Django' }));
    await user.click(screen.getByRole('button', { name: 'Create Draft Assessment' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Created draft assessment "Django Security Audit".',
    );

    await user.type(screen.getByLabelText('Task Title'), 'Enforce IsAdmin Permission');
    await user.type(
      screen.getByLabelText('Task Prompt'),
      'Explain why object ownership checks must run server-side.',
    );
    await user.click(screen.getByRole('button', { name: 'Add Task' }));

    expect(await screen.findByText('Enforce IsAdmin Permission')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publish Assessment' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Published "Django Security Audit". Candidates can now discover it.',
    );
  }, 15000);

  it('locks assessment structure and deletion in UI when candidate attempts exist', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    const lockedAssessment: AdminAssessmentDetail = {
      id: 'assess-locked',
      title: 'Live Assessment With Attempts',
      slug: 'live-assessment-with-attempts',
      description: 'Cannot mutate once candidates have started.',
      instructions: 'Be careful.',
      skills: [{ id: 'skill-1', name: 'Django', category: 'Backend' }],
      difficulty: 'INTERMEDIATE',
      duration_minutes: 30,
      max_attempts: 2,
      passing_score: 70,
      status: 'PUBLISHED',
      task_count: 1,
      attempt_count: 2,
      published_at: '2026-12-07T00:00:00Z',
      archived_at: null,
      created_at: '2026-12-07T00:00:00Z',
      updated_at: '2026-12-07T00:00:00Z',
      tasks: [
        {
          id: 'task-locked',
          assessment: 'assess-locked',
          title: 'Locked Task',
          prompt: 'Original prompt.',
          task_type: 'PRACTICAL_TEXT',
          order: 1,
          points: 20,
          config: {},
          criteria: [],
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        },
      ],
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/') && method === 'GET') {
        return jsonResponse(adminUser);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse([
          { id: 'skill-1', name: 'Django', category: 'Backend', description: '' },
        ]);
      }
      if (url.endsWith('/v1/admin/assessments/assess-locked/') && method === 'GET') {
        return jsonResponse(lockedAssessment);
      }
      if (url.includes('/v1/admin/assessments/') && method === 'GET') {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [lockedAssessment],
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/assessments']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    const itemButton = await screen.findByRole('button', {
      name: /Live Assessment With Attempts/i,
    });
    await user.click(itemButton);

    expect(await screen.findByRole('note')).toHaveTextContent(/Structure locked/i);
    expect(screen.getByRole('button', { name: 'Delete Assessment' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Task' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Archive Assessment' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Add Task' })).not.toBeInTheDocument();
  });

  it('supports assessment search, difficulty filtering, pagination, and inline task editing', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    let draftDetail: AdminAssessmentDetail = {
      id: 'assess-edit',
      title: 'Draft Editable Assessment',
      slug: 'draft-editable-assessment',
      description: 'Editable draft.',
      instructions: '',
      skills: [{ id: 'skill-1', name: 'Django', category: 'Backend' }],
      difficulty: 'BEGINNER',
      duration_minutes: 30,
      max_attempts: 3,
      passing_score: 70,
      status: 'DRAFT',
      task_count: 1,
      attempt_count: 0,
      published_at: null,
      archived_at: null,
      created_at: '2026-12-07T00:00:00Z',
      updated_at: '2026-12-07T00:00:00Z',
      tasks: [
        {
          id: 'task-edit-1',
          assessment: 'assess-edit',
          title: 'Original Task Title',
          prompt: 'Original prompt text.',
          task_type: 'PRACTICAL_TEXT',
          order: 1,
          points: 20,
          config: {},
          criteria: [],
          created_at: '2026-12-07T00:00:00Z',
          updated_at: '2026-12-07T00:00:00Z',
        },
      ],
    };

    const page2Item: AdminAssessmentSummary = {
      ...draftDetail,
      id: 'assess-page-2',
      title: 'Page Two Assessment',
      difficulty: 'EXPERT',
    };

    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/') && method === 'GET') {
        return jsonResponse(adminUser);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse([
          { id: 'skill-1', name: 'Django', category: 'Backend', description: '' },
        ]);
      }
      if (url.endsWith('/v1/admin/assessments/assess-edit/') && method === 'GET') {
        return jsonResponse(draftDetail);
      }
      if (url.endsWith('/v1/admin/assessments/assess-edit/tasks/task-edit-1/') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { title: string; points: number };
        draftDetail = {
          ...draftDetail,
          tasks: [{ ...draftDetail.tasks[0], title: body.title, points: body.points }],
        };
        return jsonResponse(draftDetail.tasks[0]);
      }
      if (url.includes('/v1/admin/assessments/') && method === 'GET') {
        requestedUrls.push(url);
        if (url.includes('page=2')) {
          return jsonResponse({
            count: 2,
            page: 2,
            page_size: 1,
            total_pages: 2,
            next: null,
            previous: '/api/v1/admin/assessments/?page=1',
            results: [page2Item],
          });
        }
        return jsonResponse({
          count: 2,
          page: 1,
          page_size: 1,
          total_pages: 2,
          next: '/api/v1/admin/assessments/?page=2',
          previous: null,
          results: [draftDetail],
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/assessments']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Draft Editable Assessment')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    // Inline edit task
    await user.click(screen.getByRole('button', { name: /Draft Editable Assessment/i }));
    await user.click(await screen.findByRole('button', { name: 'Edit Task' }));
    const editTitleInput = screen.getByLabelText('Edit Task Title');
    await user.clear(editTitleInput);
    await user.type(editTitleInput, 'Refined Task Title');
    await user.click(screen.getByRole('button', { name: 'Save Task' }));
    expect(await screen.findByText('Refined Task Title')).toBeInTheDocument();

    // Pagination + filter parameters
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page Two Assessment')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter assessments by difficulty'), 'EXPERT');
    await user.type(screen.getByLabelText('Search assessments'), 'GraphQL');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(requestedUrls.some((u) => u.includes('difficulty=EXPERT') && u.includes('search=GraphQL'))).toBe(
      true,
    );
  }, 15000);

  it('allows admin to configure REQUIRED camera monitoring policy and persists Camera Required badge', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    let assessmentsList: AdminAssessmentSummary[] = [];
    let currentDetail: AdminAssessmentDetail | null = null;
    let capturedCreateBody: Record<string, unknown> | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/') && method === 'GET') {
        return jsonResponse(adminUser);
      }
      if (url.endsWith('/v1/skills/') && method === 'GET') {
        return jsonResponse([
          { id: 'skill-1', name: 'Django', category: 'Backend', description: '' },
        ]);
      }
      if (url.endsWith('/v1/admin/assessments/') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        capturedCreateBody = body;
        currentDetail = {
          id: 'assess-cam-req',
          title: String(body.title),
          slug: 'camera-required-assessment',
          description: String(body.description),
          instructions: '',
          skills: [{ id: 'skill-1', name: 'Django', category: 'Backend' }],
          difficulty: 'INTERMEDIATE',
          duration_minutes: 30,
          max_attempts: 2,
          passing_score: 70,
          camera_policy: (body.camera_policy as 'OPTIONAL' | 'REQUIRED') ?? 'OPTIONAL',
          status: 'DRAFT',
          task_count: 0,
          attempt_count: 0,
          published_at: null,
          archived_at: null,
          created_at: '2026-12-09T00:00:00Z',
          updated_at: '2026-12-09T00:00:00Z',
          tasks: [],
        };
        assessmentsList = [currentDetail];
        return jsonResponse(currentDetail, 201);
      }
      if (url.endsWith('/v1/admin/assessments/assess-cam-req/') && method === 'GET') {
        return jsonResponse(currentDetail);
      }
      if (url.includes('/v1/admin/assessments/') && method === 'GET') {
        return jsonResponse({
          count: assessmentsList.length,
          next: null,
          previous: null,
          results: assessmentsList,
        });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/assessments']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Manage Assessments' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Title'), 'Camera Verified Challenge');
    await user.type(screen.getByLabelText('Description'), 'Requires active camera monitoring.');
    await user.selectOptions(screen.getByLabelText('Camera Monitoring Policy'), 'REQUIRED');
    await user.click(screen.getByRole('checkbox', { name: 'Django' }));
    await user.click(screen.getByRole('button', { name: 'Create Draft Assessment' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Created draft assessment "Camera Verified Challenge".',
    );
    expect(capturedCreateBody?.camera_policy).toBe('REQUIRED');
    expect(screen.getByText('Camera Required')).toBeInTheDocument();
  });
});
