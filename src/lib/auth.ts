// Sign-up, sign-in and sign-out, all through the TogetherPlan API.
import { signIn, type SignedIn } from '@/lib/api';
import { setToken } from '@/lib/session';
import type { UserProfile } from '@/lib/types';

function keep({ token, user }: SignedIn): UserProfile {
  setToken(token);
  return user;
}

export const signUpWithEmail = async (email: string, password: string, displayName: string) =>
  keep(await signIn('register', { email, password, displayName }));

export const signInWithEmail = async (email: string, password: string) =>
  keep(await signIn('login', { email, password }));

export const signOut = async () => {
  setToken(null);
};
