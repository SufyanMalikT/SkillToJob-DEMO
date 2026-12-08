export type UserRole = 'CANDIDATE' | 'EMPLOYER' | 'ADMIN';

export type PublicRegistrationRole = 'CANDIDATE' | 'EMPLOYER';

export interface AuthUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_active: boolean;
  date_joined: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

export interface RegisterPayload {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: PublicRegistrationRole;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ProfileUpdatePayload {
  first_name?: string;
  last_name?: string;
}

export type FieldErrors = Record<string, string[]>;
