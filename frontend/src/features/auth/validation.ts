import type { PublicRegistrationRole } from './types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface RegisterFormValues {
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  confirmPassword: string;
  role: PublicRegistrationRole;
}

export interface ProfileFormValues {
  first_name: string;
  last_name: string;
}

export type ValidationErrors<T> = Partial<Record<keyof T, string>>;

export function validateLoginForm(values: LoginFormValues): ValidationErrors<LoginFormValues> {
  const errors: ValidationErrors<LoginFormValues> = {};
  const email = values.email.trim();

  if (!email) {
    errors.email = 'Email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  }

  return errors;
}

export function validateRegisterForm(
  values: RegisterFormValues,
): ValidationErrors<RegisterFormValues> {
  const errors: ValidationErrors<RegisterFormValues> = {};
  const email = values.email.trim();

  if (!email) {
    errors.email = 'Email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!values.first_name.trim()) {
    errors.first_name = 'First name is required.';
  }

  if (!values.last_name.trim()) {
    errors.last_name = 'Last name is required.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (values.role !== 'CANDIDATE' && values.role !== 'EMPLOYER') {
    errors.role = 'Role must be Candidate or Employer.';
  }

  return errors;
}

export function validateProfileForm(
  values: ProfileFormValues,
): ValidationErrors<ProfileFormValues> {
  const errors: ValidationErrors<ProfileFormValues> = {};

  if (!values.first_name.trim()) {
    errors.first_name = 'First name cannot be blank.';
  }

  if (!values.last_name.trim()) {
    errors.last_name = 'Last name cannot be blank.';
  }

  return errors;
}
