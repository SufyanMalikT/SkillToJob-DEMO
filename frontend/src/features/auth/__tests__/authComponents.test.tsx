import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppLayout } from '../../../layouts/AppLayout';
import { AuthApiError } from '../authApi';
import { AuthContext, type AuthContextValue } from '../authContextInstance';
import { LoginForm } from '../components/LoginForm';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { RegisterForm } from '../components/RegisterForm';
import { RoleRoute } from '../components/RoleRoute';
import type { AuthUser } from '../types';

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

describe('Auth components', () => {
  it('validates LoginForm, toggles password visibility, and displays loading state', async () => {
    const user = userEvent.setup();
    let resolveLogin!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(<LoginForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(passwordInput, 'Str0ng!Pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('button', { name: 'Signing in...' })).toBeDisabled();
    resolveLogin();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled());
  });

  it('renders server errors on LoginForm', async () => {
    const user = userEvent.setup();
    const failingSubmit = vi
      .fn()
      .mockRejectedValue(new AuthApiError('Invalid email or password.', 401));
    render(<LoginForm onSubmit={failingSubmit} />);

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('validates RegisterForm password confirmation and excludes ADMIN role option', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RegisterForm onSubmit={onSubmit} />);

    expect(screen.getByRole('radio', { name: 'Candidate' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Employer' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /admin/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'Str0ng!Pass');
    await user.type(screen.getByLabelText('Confirm password'), 'Mismatch!123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    const passwordInput = screen.getByLabelText('Password');
    const confirmInput = screen.getByLabelText('Confirm password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(confirmInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(confirmInput).toHaveAttribute('type', 'text');
  });

  it('displays RegisterForm loading state and server field errors', async () => {
    const user = userEvent.setup();
    const failingSubmit = vi
      .fn()
      .mockRejectedValue(
        new AuthApiError('Registration failed.', 400, { email: ['Email already registered.'] }),
      );
    render(<RegisterForm onSubmit={failingSubmit} />);

    await user.type(screen.getByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'Str0ng!Pass');
    await user.type(screen.getByLabelText('Confirm password'), 'Str0ng!Pass');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Registration failed.')).toBeInTheDocument();
    expect(screen.getByText('Email already registered.')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from ProtectedRoute to /login', () => {
    render(
      <AuthContext.Provider value={makeAuthContext()}>
        <MemoryRouter initialEntries={['/candidate/dashboard']}>
          <Routes>
            <Route path="/login" element={<div>Login View</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/candidate/dashboard" element={<div>Candidate View</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Login View')).toBeInTheDocument();
  });

  it('enforces RoleRoute and calls logout from AppLayout', async () => {
    const user = userEvent.setup();
    const candidateUser: AuthUser = {
      id: 'uuid-1',
      email: 'ada@example.com',
      first_name: 'Ada',
      last_name: 'Lovelace',
      role: 'CANDIDATE',
      is_active: true,
      date_joined: '2026-12-06T00:00:00Z',
    };

    const logoutMock = vi.fn().mockResolvedValue(undefined);
    render(
      <AuthContext.Provider
        value={makeAuthContext({
          user: candidateUser,
          isAuthenticated: true,
          logout: logoutMock,
        })}
      >
        <MemoryRouter initialEntries={['/employer/dashboard']}>
          <Routes>
            <Route path="/login" element={<div>Login View</div>} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
                <Route element={<RoleRoute allowedRoles={['EMPLOYER']} />}>
                  <Route path="/employer/dashboard" element={<div>Employer View</div>} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Log out' })[0]);
    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
  });
});
