// The sign-in token from the TogetherPlan API, kept in the browser between visits.
// Other parts of the app hear about sign-ins and sign-outs through onSessionChange.
const KEY = 'together-plan.token';
const EVENT = 'together-plan:session';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(KEY, token);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage can be off (private browsing in some browsers); the sign-in then lasts for this page.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Calls fn after every sign-in or sign-out, in this tab and in other tabs. Returns an unsubscribe. */
export function onSessionChange(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}
