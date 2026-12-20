import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import { auth } from './config';
import { getMe, updateMe } from '@/lib/api';

function requireAuth(): Auth {
  if (!auth) throw new Error("Sign-in isn't set up yet. The Firebase settings are missing.");
  return auth;
}

export const signUpWithEmail = async (email: string, password: string, displayName: string) => {
  const { user } = await createUserWithEmailAndPassword(requireAuth(), email, password);
  await updateProfile(user, { displayName });
  await getMe(); // makes the profile
  return updateMe({ displayName });
};

export const signInWithEmail = async (email: string, password: string) => {
  await signInWithEmailAndPassword(requireAuth(), email, password);
  return getMe();
};

export const signInWithGoogle = async () => {
  await signInWithPopup(requireAuth(), new GoogleAuthProvider());
  return getMe();
};

export const signOut = async () => {
  if (auth) await firebaseSignOut(auth);
};
