import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  setUnauthorizedHandler,
  updateCurrentUser,
} from './authApi';
import { AuthContext, type AuthContextValue } from './authContextInstance';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './tokenStorage';
import type { AuthUser, LoginPayload, ProfileUpdatePayload, RegisterPayload } from './types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(getAccessToken() || getRefreshToken()),
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const hydrateSession = async () => {
      if (!getAccessToken() && !getRefreshToken()) {
        if (isMounted) {
          setIsLoading(false);
        }
        return;
      }

      try {
        const currentUser = await fetchCurrentUser();
        if (isMounted) {
          setUser(currentUser);
        }
      } catch {
        clearTokens();
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void hydrateSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const response = await loginUser(payload);
    setTokens(response.tokens);
    setUser(response.user);
    return response.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const response = await registerUser(payload);
    setTokens(response.tokens);
    setUser(response.user);
    return response.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const refreshToken = getRefreshToken();
    const accessToken = getAccessToken();

    try {
      if (refreshToken && accessToken) {
        await logoutUser(refreshToken, accessToken);
      }
    } catch {
      // Best-effort server blacklisting; always clear local session state.
    } finally {
      clearTokens();
      setUser(null);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUser> => {
    const currentUser = await fetchCurrentUser();
    setUser(currentUser);
    return currentUser;
  }, []);

  const updateProfile = useCallback(async (payload: ProfileUpdatePayload): Promise<AuthUser> => {
    const updatedUser = await updateCurrentUser(payload);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshProfile,
      updateProfile,
    }),
    [user, isLoading, login, register, logout, refreshProfile, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
