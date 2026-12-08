import { describe, expect, it } from 'vitest';
import { validateLoginForm, validateProfileForm, validateRegisterForm } from '../validation';

describe('auth validation', () => {
  it('validates login fields', () => {
    expect(validateLoginForm({ email: '', password: '' })).toEqual({
      email: 'Email is required.',
      password: 'Password is required.',
    });

    expect(validateLoginForm({ email: 'invalid', password: 'secret' })).toEqual({
      email: 'Enter a valid email address.',
    });

    expect(validateLoginForm({ email: 'ada@example.com', password: 'secret' })).toEqual({});
  });

  it('validates registration fields including password confirmation and role', () => {
    const errors = validateRegisterForm({
      email: 'bad-email',
      first_name: ' ',
      last_name: '',
      password: 'short',
      confirmPassword: 'different',
      role: 'ADMIN' as never,
    });

    expect(errors.email).toBe('Enter a valid email address.');
    expect(errors.first_name).toBe('First name is required.');
    expect(errors.last_name).toBe('Last name is required.');
    expect(errors.password).toBe('Password must be at least 8 characters.');
    expect(errors.confirmPassword).toBe('Passwords do not match.');
    expect(errors.role).toBe('Role must be Candidate or Employer.');
  });

  it('validates profile update fields', () => {
    expect(validateProfileForm({ first_name: '', last_name: '  ' })).toEqual({
      first_name: 'First name cannot be blank.',
      last_name: 'Last name cannot be blank.',
    });
    expect(validateProfileForm({ first_name: 'Ada', last_name: 'Lovelace' })).toEqual({});
  });
});
