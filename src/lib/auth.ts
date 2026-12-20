// Sign-up, sign-in and sign-out, all through the TogetherPlan API.
import { signIn, type SignedIn } from '@/lib/api';
import { setToken } from '@/lib/session';
import type { UserProfile } from '@/lib/types';

/** Empty when Google sign-in isn't set up; the Google button then doesn't show. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

function keep({ token, user }: SignedIn): UserProfile {
  setToken(token);
  return user;
}

export const signUpWithEmail = async (email: string, password: string, displayName: string) =>
  keep(await signIn('register', { email, password, displayName }));

export const signInWithEmail = async (email: string, password: string) =>
  keep(await signIn('login', { email, password }));

/** credential is the ID token that Google's button hands back. */
export const signInWithGoogle = async (credential: string) => keep(await signIn('google', { credential }));

export const signOut = async () => {
  setToken(null);
};
