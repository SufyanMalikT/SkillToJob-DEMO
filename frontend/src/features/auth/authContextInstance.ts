import { createContext } from 'react';
import type { AuthUser, LoginPayload, ProfileUpdatePayload, RegisterPayload } from './types';

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<AuthUser>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<AuthUser>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
