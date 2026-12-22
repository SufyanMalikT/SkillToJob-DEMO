import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../AuthContext';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '../tokenStorage';
import type { AuthUser } from '../types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialEntries: string[] = ['/']) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('Authentication integration flows', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const candidateUser: AuthUser = {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'candidate@example.com',
    first_name: 'Ada',
    last_name: 'Lovelace',
    role: 'CANDIDATE',
    is_active: true,
    date_joined: '2026-12-06T00:00:00Z',
  };

  const employerUser: AuthUser = {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'employer@example.com',
    first_name: 'Grace',
    last_name: 'Hopper',
    role: 'EMPLOYER',
    is_active: true,
    date_joined: '2026-12-06T00:00:00Z',
  };

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers a candidate and navigates to the candidate dashboard', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          user: candidateUser,
          tokens: { access: 'cand-access', refresh: 'cand-refresh' },
        },
        201,
      ),
    );

    renderApp(['/register']);

    await user.type(await screen.findByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'candidate@example.com');
    await user.type(screen.getByLabelText('Password'), 'Str0ng!Pass99');
    await user.type(screen.getByLabelText('Confirm password'), 'Str0ng!Pass99');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Candidate Workspace')).toBeInTheDocument();
    expect(getAccessToken()).toBe('cand-access');
    expect(getRefreshToken()).toBe('cand-refresh');
  });

  it('registers an employer and navigates to the employer dashboard', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          user: employerUser,
          tokens: { access: 'emp-access', refresh: 'emp-refresh' },
        },
        201,
      ),
    );

    renderApp(['/register']);

    await user.click(await screen.findByRole('radio', { name: 'Employer' }));
    await user.type(screen.getByLabelText('First name'), 'Grace');
    await user.type(screen.getByLabelText('Last name'), 'Hopper');
    await user.type(screen.getByLabelText('Email address'), 'employer@example.com');
    await user.type(screen.getByLabelText('Password'), 'Str0ng!Pass99');
    await user.type(screen.getByLabelText('Confirm password'), 'Str0ng!Pass99');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Employer Workspace')).toBeInTheDocument();
  });

  it('logs in, navigates to profile, updates permitted fields, and logs out', async () => {
    const user = userEvent.setup();
    const updatedCandidate: AuthUser = {
      ...candidateUser,
      first_name: 'Augusta',
      last_name: 'King',
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.endsWith('/v1/auth/login/') && method === 'POST') {
        return jsonResponse({
          user: candidateUser,
          tokens: { access: 'login-access', refresh: 'login-refresh' },
        });
      }
      if (url.endsWith('/v1/auth/me/') && method === 'PATCH') {
        return jsonResponse(updatedCandidate);
      }
      if (url.endsWith('/v1/auth/logout/') && method === 'POST') {
        return jsonResponse({ detail: 'Successfully logged out.' });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/login']);

    await user.type(await screen.findByLabelText('Email address'), 'candidate@example.com');
    await user.type(screen.getByLabelText('Password'), 'Str0ng!Pass99');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Candidate Workspace')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Account' }));
    expect(await screen.findByRole('heading', { name: 'Your Profile' })).toBeInTheDocument();

    const firstNameInput = screen.getByLabelText('First name');
    const lastNameInput = screen.getByLabelText('Last name');
    await user.clear(firstNameInput);
    await user.type(firstNameInput, 'Augusta');
    await user.clear(lastNameInput);
    await user.type(lastNameInput, 'King');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Profile updated successfully.');

    await user.click(screen.getAllByRole('button', { name: 'Log out' })[0]);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('persists session on reload and refreshes expired access tokens transparently', async () => {
    setTokens({ access: 'expired-access', refresh: 'valid-refresh' });

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const auth = new Headers(init?.headers).get('Authorization');

      if (url.endsWith('/v1/auth/me/') && auth === 'Bearer expired-access') {
        return jsonResponse({ detail: 'Token expired' }, 401);
      }
      if (url.endsWith('/v1/auth/refresh/')) {
        return jsonResponse({ access: 'fresh-access', refresh: 'fresh-refresh' });
      }
      if (url.endsWith('/v1/auth/me/') && auth === 'Bearer fresh-access') {
        return jsonResponse(candidateUser);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderApp(['/candidate/dashboard']);

    expect(await screen.findByText('Candidate Workspace')).toBeInTheDocument();
    expect(getAccessToken()).toBe('fresh-access');
    expect(getRefreshToken()).toBe('fresh-refresh');
  });

  it('logs out and redirects to login when refresh token is invalid on reload', async () => {
    setTokens({ access: 'expired-access', refresh: 'invalid-refresh' });

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/refresh/')) {
        return jsonResponse({ detail: 'Token is invalid or expired' }, 401);
      }
      return jsonResponse({ detail: 'Unauthorized' }, 401);
    });

    renderApp(['/candidate/dashboard']);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    await waitFor(() => {
      expect(getAccessToken()).toBeNull();
      expect(getRefreshToken()).toBeNull();
    });
  });

  it('blocks unauthorized role access to employer dashboard', async () => {
    setTokens({ access: 'valid-access', refresh: 'valid-refresh' });
    fetchMock.mockResolvedValueOnce(jsonResponse(candidateUser));

    renderApp(['/employer/dashboard']);

    expect(await screen.findByRole('heading', { name: 'Unauthorized' })).toBeInTheDocument();
    expect(
      screen.getByText(/Your current role \(CANDIDATE\) does not have permission/i),
    ).toBeInTheDocument();
  });
});
