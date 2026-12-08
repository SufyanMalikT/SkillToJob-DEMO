import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { clearTokens, setTokens } from '../../auth/tokenStorage';
import type { AuthUser } from '../../auth/types';
import type { AdminSkillRecord } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Admin Canonical Skill Catalog Governance', () => {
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
    first_name: 'Alan',
    last_name: 'Turing',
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

  it('prevents non-admin users from accessing /admin/skills', async () => {
    setTokens({ access: 'cand-access', refresh: 'cand-refresh' });
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith('/v1/auth/me/')) {
        return jsonResponse(candidateUser);
      }
      return jsonResponse({ detail: 'Forbidden' }, 403);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/skills']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
  });

  it('allows admins to list, create, rename, and safely delete unreferenced skills while blocking referenced deletes', async () => {
    const user = userEvent.setup();
    setTokens({ access: 'admin-access', refresh: 'admin-refresh' });

    let skills: AdminSkillRecord[] = [
      {
        id: 'skill-ref',
        name: 'TypeScript',
        category: 'Programming Languages',
        description: 'Typed JavaScript.',
        created_at: '2026-12-07T00:00:00Z',
        updated_at: '2026-12-07T00:00:00Z',
        usage: {
          assessment_count: 1,
          candidate_skill_count: 2,
          evidence_count: 1,
          submission_count: 1,
          total_references: 5,
          can_delete: false,
        },
      },
      {
        id: 'skill-free',
        name: 'Rust',
        category: 'Systems',
        description: 'Memory-safe systems language.',
        created_at: '2026-12-07T00:00:00Z',
        updated_at: '2026-12-07T00:00:00Z',
        usage: {
          assessment_count: 0,
          candidate_skill_count: 0,
          evidence_count: 0,
          submission_count: 0,
          total_references: 0,
          can_delete: true,
        },
      },
    ];

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/me/') && method === 'GET') {
        return jsonResponse(adminUser);
      }
      if (url.includes('/v1/admin/skills/') && method === 'GET') {
        return jsonResponse({
          count: skills.length,
          page: 1,
          page_size: 20,
          total_pages: 1,
          next: null,
          previous: null,
          results: skills,
        });
      }
      if (url.endsWith('/v1/admin/skills/') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          name: string;
          category: string;
          description?: string;
        };
        const created: AdminSkillRecord = {
          id: 'skill-new',
          name: body.name,
          category: body.category,
          description: body.description ?? '',
          created_at: '2026-12-08T00:00:00Z',
          updated_at: '2026-12-08T00:00:00Z',
          usage: {
            assessment_count: 0,
            candidate_skill_count: 0,
            evidence_count: 0,
            submission_count: 0,
            total_references: 0,
            can_delete: true,
          },
        };
        skills = [...skills, created];
        return jsonResponse(created, 201);
      }
      if (url.endsWith('/v1/admin/skills/skill-free/') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as {
          name: string;
          category: string;
          description?: string;
        };
        skills = skills.map((s) =>
          s.id === 'skill-free'
            ? {
                ...s,
                name: body.name,
                category: body.category,
                description: body.description ?? s.description,
              }
            : s,
        );
        return jsonResponse(skills.find((s) => s.id === 'skill-free'));
      }
      if (url.endsWith('/v1/admin/skills/skill-new/') && method === 'DELETE') {
        skills = skills.filter((s) => s.id !== 'skill-new');
        return new Response(null, { status: 204 });
      }
      return jsonResponse({ detail: 'Unhandled' }, 500);
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/skills']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Canonical Skill Catalog' })).toBeInTheDocument();
    expect(await screen.findByText('TypeScript')).toBeInTheDocument();
    expect(screen.getByText('In use (5 references)')).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    // First card (TypeScript) is referenced -> disabled; second card (Rust) is unreferenced -> enabled
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).toBeEnabled();

    // Create a new canonical skill
    await user.type(screen.getByLabelText('Skill Name'), 'GraphQL');
    await user.type(screen.getByLabelText('Category'), 'Backend Architecture');
    await user.type(screen.getByLabelText('Description (optional)'), 'API schema design');
    await user.click(screen.getByRole('button', { name: 'Create Skill' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Added canonical skill "GraphQL".');
    expect(screen.getByText('GraphQL')).toBeInTheDocument();

    // Edit Rust inline
    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    await user.click(editButtons[1]);
    const editName = screen.getByLabelText('Skill Name', { selector: '#edit-skill-name-skill-free' });
    await user.clear(editName);
    await user.type(editName, 'Rust Core');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Updated canonical skill "Rust Core".',
    );
    expect(screen.getByText('Rust Core')).toBeInTheDocument();

    // Delete unreferenced GraphQL skill via ConfirmDialog
    const updatedDeletes = screen.getAllByRole('button', { name: 'Delete' });
    await user.click(updatedDeletes[2]);
    expect(screen.getByText('Delete canonical skill?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Skill' }));

    await waitFor(() => {
      expect(screen.queryByText('GraphQL')).not.toBeInTheDocument();
    });
  }, 15000);
});
