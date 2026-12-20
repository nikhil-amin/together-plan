'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getMe } from '@/lib/api';
import { getToken, onSessionChange } from '@/lib/session';
import type { UserProfile } from '@/lib/types';

interface AuthContextType {
  /** The signed-in person's profile, or null when signed out. */
  user: UserProfile | null;
  loading: boolean;
  /** Set when signed in but the profile couldn't be loaded, such as when the API is down. */
  error: string | null;
  /** Loads the profile again, after a change such as making or leaving a plan. */
  refreshUser: () => Promise<void>;
  isAuthenticating: boolean;
  setIsAuthenticating: (isAuthenticating: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setError(null);
      return;
    }
    try {
      setUser(await getMe());
      setError(null);
    } catch (err) {
      // A 401 has already cleared the token, which signs the person out.
      if ((err as { status?: number }).status === 401) setUser(null);
      else setError(err instanceof Error ? err.message : 'Could not load your profile.');
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      await refreshUser();
      setLoading(false);
      setIsAuthenticating(false);
    };
    void load();
    return onSessionChange(() => void load());
  }, [refreshUser]);

  return (
    <AuthContext.Provider value={{ user, loading, error, refreshUser, isAuthenticating, setIsAuthenticating }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
