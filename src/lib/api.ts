// Talks to the TogetherPlan API (the api/ folder: Express on AWS Lambda, data in MongoDB).
// Every request but sign-in carries the API's own sign-in token, which the API checks.
import { getToken, setToken } from '@/lib/session';
import type { Task, TaskInput, UserProfile, WeddingSession } from '@/lib/types';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function call<T>(method: string, path: string, body?: unknown, { signedIn = true } = {}): Promise<T> {
  const token = signedIn ? getToken() : null;
  if (signedIn && !token) throw new ApiError('Please sign in.', 401);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Couldn't reach TogetherPlan. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // An expired or unknown sign-in signs the person out, and the app shows the sign-in page.
    if (res.status === 401 && signedIn) setToken(null);
    throw new ApiError(typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.', res.status);
  }
  return data as T;
}

type Json<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] };

export const toWedding = (w: Json<WeddingSession>): WeddingSession => ({
  ...w,
  weddingDate: new Date(w.weddingDate),
  createdAt: new Date(w.createdAt),
});

export const toTask = (t: Json<Task>): Task => ({
  ...t,
  deadline: new Date(t.deadline),
  createdAt: new Date(t.createdAt),
  lastUpdatedAt: new Date(t.lastUpdatedAt),
});

const taskBody = (input: Partial<TaskInput>) => ({
  ...input,
  ...(input.deadline ? { deadline: input.deadline.toISOString() } : {}),
});

export interface SignedIn {
  token: string;
  user: UserProfile;
}

/** Sign up (register), sign in with a password (login) or with Google (google). */
export const signIn = (how: 'register' | 'login' | 'google', body: Record<string, string>) =>
  call<SignedIn>('POST', `/auth/${how}`, body, { signedIn: false });

// The signed-in person's profile.
export const getMe = () => call<UserProfile>('GET', '/me');
export const updateMe = (changes: { displayName: string }) => call<UserProfile>('PATCH', '/me', changes);

export const createWedding = async (weddingDate: Date) =>
  toWedding(await call('POST', '/weddings', { weddingDate: weddingDate.toISOString() }));
export const joinWedding = async (shareCode: string) => toWedding(await call('POST', '/weddings/join', { shareCode }));
export const getWedding = async (id: string) => toWedding(await call('GET', `/weddings/${encodeURIComponent(id)}`));
export const updateWedding = async (id: string, changes: { weddingDate: Date }) =>
  toWedding(await call('PATCH', `/weddings/${encodeURIComponent(id)}`, { weddingDate: changes.weddingDate.toISOString() }));
export const leaveWedding = (id: string) => call<void>('POST', `/weddings/${encodeURIComponent(id)}/leave`);
export const deleteWedding = (id: string) => call<void>('DELETE', `/weddings/${encodeURIComponent(id)}`);
export const getPartners = (id: string) => call<UserProfile[]>('GET', `/weddings/${encodeURIComponent(id)}/partners`);

const tasksPath = (weddingId: string) => `/weddings/${encodeURIComponent(weddingId)}/tasks`;
export const listTasks = async (weddingId: string) =>
  (await call<Json<Task>[]>('GET', tasksPath(weddingId))).map(toTask);
export const createTask = async (weddingId: string, input: TaskInput) =>
  toTask(await call('POST', tasksPath(weddingId), taskBody(input)));
export const updateTask = async (weddingId: string, taskId: string, changes: Partial<TaskInput>) =>
  toTask(await call('PATCH', `${tasksPath(weddingId)}/${encodeURIComponent(taskId)}`, taskBody(changes)));
export const deleteTask = (weddingId: string, taskId: string) =>
  call<void>('DELETE', `${tasksPath(weddingId)}/${encodeURIComponent(taskId)}`);
