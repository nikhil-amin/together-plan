'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { getMe } from '@/lib/api';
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
    if (!auth?.currentUser) {
      setUser(null);
      return;
    }
    try {
      setUser(await getMe());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your profile.');
    }
  }, []);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    return onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      if (firebaseUser) {
        await refreshUser();
      } else {
        setUser(null);
        setError(null);
      }
      setLoading(false);
      setIsAuthenticating(false);
    });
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
