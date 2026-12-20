'use client';

import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID, signInWithGoogle } from '@/lib/auth';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

// Google's own "Sign in with Google" button (Google Identity Services). Google hands back an ID
// token, and the API checks it and signs the person in. Shows nothing when Google sign-in isn't
// set up (no NEXT_PUBLIC_GOOGLE_CLIENT_ID).

type Gsi = {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
};

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
let scriptPromise: Promise<Gsi> | null = null;

function loadGsi(): Promise<Gsi> {
  const ready = () => (window as unknown as { google?: Gsi }).google;
  if (ready()?.accounts?.id) return Promise.resolve(ready()!);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (ready()?.accounts?.id ? resolve(ready()!) : reject(new Error('Google sign-in did not load.')));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Google sign-in did not load.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export function GoogleSignInButton() {
  const { setIsAuthenticating } = useAuth();
  const { toast } = useToast();
  const holder = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    loadGsi()
      .then((gsi) => {
        if (cancelled || !holder.current) return;
        gsi.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async ({ credential }) => {
            if (!credential) return;
            setIsAuthenticating(true);
            try {
              await signInWithGoogle(credential);
            } catch (error) {
              toast({
                variant: 'destructive',
                title: 'Sign-in failed',
                description: (error as Error).message || 'Could not sign in with Google. Please try again.',
              });
              setIsAuthenticating(false);
            }
          },
        });
        gsi.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          width: holder.current.offsetWidth || 320,
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [setIsAuthenticating, toast]);

  if (!GOOGLE_CLIENT_ID || failed) return null;

  return (
    <>
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
        </div>
      </div>
      <div ref={holder} className="flex w-full justify-center" />
    </>
  );
}
