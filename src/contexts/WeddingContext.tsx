'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Task, UserProfile, WeddingSession } from '@/lib/types';
import { useAuth } from './AuthContext';
import { getPartners, getWedding, listTasks } from '@/lib/api';

/** How often the plan is fetched again while the app is open, so a partner's changes show up. */
const REFRESH_MS = 20_000;

interface WeddingContextType {
  weddingSession: WeddingSession | null;
  setWeddingSession: (session: WeddingSession | null) => void;
  loadingSession: boolean;
  tasks: Task[];
  loadingTasks: boolean;
  partners: UserProfile[];
  /** Fetches the plan, its tasks and its people again, such as right after a change. */
  refresh: () => Promise<void>;
}

const WeddingContext = createContext<WeddingContextType | undefined>(undefined);

export const WeddingProvider = ({ children }: { children: ReactNode }) => {
  const { user, loading: authLoading } = useAuth();
  const [weddingSession, setWeddingSession] = useState<WeddingSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [partners, setPartners] = useState<UserProfile[]>([]);
  const weddingId = user?.activeWeddingId ?? null;
  // Answers for a plan the person has since left are dropped.
  const currentId = useRef<string | null>(null);
  currentId.current = weddingId;

  const refresh = useCallback(async () => {
    const id = weddingId;
    if (!id) return;
    try {
      const [wedding, taskList, people] = await Promise.all([getWedding(id), listTasks(id), getPartners(id)]);
      if (currentId.current !== id) return;
      setWeddingSession(wedding);
      setTasks(taskList);
      setPartners(people);
    } catch (err) {
      if (currentId.current !== id) return;
      // 404: the plan was deleted or this person was taken out of it.
      if ((err as { status?: number }).status === 404) {
        setWeddingSession(null);
        setTasks([]);
        setPartners([]);
      } else {
        console.error('Could not load the wedding plan:', err);
      }
    } finally {
      if (currentId.current === id) {
        setLoadingSession(false);
        setLoadingTasks(false);
      }
    }
  }, [weddingId]);

  useEffect(() => {
    if (authLoading) {
      setLoadingSession(true);
      return;
    }
    if (!weddingId) {
      setWeddingSession(null);
      setTasks([]);
      setPartners([]);
      setLoadingSession(false);
      setLoadingTasks(false);
      return;
    }
    setLoadingSession(true);
    setLoadingTasks(true);
    void refresh();

    const tick = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [authLoading, weddingId, refresh]);

  return (
    <WeddingContext.Provider
      value={{ weddingSession, setWeddingSession, loadingSession, tasks, loadingTasks, partners, refresh }}
    >
      {children}
    </WeddingContext.Provider>
  );
};

export const useWedding = () => {
  const context = useContext(WeddingContext);
  if (context === undefined) {
    throw new Error('useWedding must be used within a WeddingProvider');
  }
  return context;
};
