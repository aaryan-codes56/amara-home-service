import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth, useClerk, useUser } from '@clerk/react';
import { request } from './api';
import { SessionContext } from './session-context';

// Kept per tab, so the customer and provider demos can be open side by side.
const DEMO_KEY = 'amara.demo';
const noAccount = { ready: true, signedIn: false, name: null, getToken: async () => null, signOut: async () => {} };

/** Reads the Clerk account. Only used when a Clerk key is configured. */
export function ClerkSessionProvider({ children }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress.split('@')[0] || null;
  const account = useMemo(
    () => ({ ready: isLoaded, signedIn: Boolean(isSignedIn), name, getToken, signOut }),
    [isLoaded, isSignedIn, name, getToken, signOut],
  );
  return <SessionProvider account={account} hasAccounts>{children}</SessionProvider>;
}

function readDemo() {
  try {
    return JSON.parse(sessionStorage.getItem(DEMO_KEY));
  } catch {
    return null;
  }
}

export function SessionProvider({ account = noAccount, hasAccounts = false, children }) {
  const [demo, setDemo] = useState(readDemo); // { role, token }
  const demoToken = demo?.token;
  const [profile, setProfile] = useState(null);
  const [version, setVersion] = useState(0);

  // A demo works straight away, even if Clerk is slow or blocked.
  const signedIn = Boolean(demoToken) || account.signedIn;
  const ready = Boolean(demoToken) || account.ready;

  const accountToken = account.getToken;
  const getToken = useCallback(async () => demoToken ?? accountToken(), [demoToken, accountToken]);

  const endDemo = useCallback(() => {
    sessionStorage.removeItem(DEMO_KEY);
    setDemo(null);
    setProfile(null);
  }, []);

  useEffect(() => {
    if (!signedIn) return undefined;
    let current = true;
    (async () => {
      try {
        const token = await getToken();
        let me = await request('/me', { token });
        if (!me.name && !me.isDemo && account.name) {
          me = await request('/me', { method: 'PATCH', body: { name: account.name }, token });
        }
        if (current) setProfile(me);
      } catch (err) {
        if (current && err.status === 401 && demoToken) endDemo();
      }
    })();
    return () => { current = false; };
  }, [signedIn, getToken, account.name, demoToken, endDemo, version]);

  const value = useMemo(() => ({
    ready,
    signedIn,
    hasAccounts,
    demoRole: demo?.role,
    profile: signedIn ? profile : null,
    getToken,
    refresh: () => setVersion((v) => v + 1),
    send: async (path, body, method = 'POST') => request(path, { method, body, token: await getToken() }),
    startDemo: async (role) => {
      const { token } = await request('/demo', { method: 'POST', body: { role } });
      sessionStorage.setItem(DEMO_KEY, JSON.stringify({ role, token }));
      setProfile(null);
      setDemo({ role, token });
    },
    signOut: async () => {
      if (demoToken) endDemo();
      else {
        await account.signOut();
        setProfile(null);
      }
    },
  }), [ready, signedIn, hasAccounts, profile, getToken, demo, demoToken, endDemo, account]);

  return <SessionContext value={value}>{children}</SessionContext>;
}
