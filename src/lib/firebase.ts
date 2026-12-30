import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { _getInstance } from '@firebase/auth/internal';
import { Firestore, connectFirestoreEmulator, disableNetwork, enableNetwork, initializeFirestore } from 'firebase/firestore';

/**
 * Firebase, for accounts. Set up from the VITE_FIREBASE_* settings (the web app's public config from the Firebase
 * console). Without them Corprax runs as a demo: no accounts, and the view switcher in the menu.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseEnabled = !!(config.apiKey && config.projectId);

let app: FirebaseApp | undefined;
let authInstance: Auth | undefined;
let dbInstance: Firestore | undefined;

if (firebaseEnabled) {
  app = initializeApp(config);
  // Without the Google pop-up's helper: on phones and Safari, Firebase loads it (a hidden page of Google's) before it says
  // who's signed in, waiting up to a minute, and the loading screen with it (user, 2026-12-30). It's loaded once that's
  // known instead, so the pop-up still opens on the tap, and given to each Google sign-in (googlePopup)
  authInstance = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
  const ready = authInstance;
  void ready.authStateReady().then(() => {
    if (!ready.currentUser) void warmGooglePopup();
  });
  // Profiles leave optional fields unset; Firestore would refuse them otherwise
  dbInstance = initializeFirestore(app, { ignoreUndefinedProperties: true });
  // Local testing against the Firebase emulators
  if (import.meta.env.VITE_FIREBASE_EMULATORS === 'true') {
    connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
  }
}

// Only called when firebaseEnabled
export const auth = () => authInstance!;
export const db = () => dbInstance!;

export const googlePopup = browserPopupRedirectResolver;
type Helper = { _initialize: (auth: Auth) => Promise<unknown> };
// Safe to call again: Firebase keeps the one it loaded, and a failure is retried by the sign-in itself
export const warmGooglePopup = async () => {
  if (typeof window === 'undefined') return;
  try {
    await (_getInstance as unknown as (r: unknown) => Helper)(googlePopup)._initialize(authInstance!);
  } catch {
    // The sign-in tries again
  }
};

// Drops the database connection and opens a new one: a phone that slept or changed network can be left holding a dead
// one that never answers. Everything being listened to carries on by itself
let reconnecting = false;
export async function reconnect() {
  if (!dbInstance || reconnecting) return;
  reconnecting = true;
  try {
    await disableNetwork(dbInstance);
  } finally {
    await enableNetwork(dbInstance).catch(() => {});
    reconnecting = false;
  }
}

// While there's no connection Firestore answers "nothing there" from its empty memory. That isn't an answer: taken as
// one, an account looks deleted and every list empty. True once an answer is worth using
export const answered = (snap: { metadata: { fromCache: boolean } }, hasData: boolean) => hasData || !snap.metadata.fromCache;

// One read, tried again while the connection comes back
export async function withRetry<T>(read: () => Promise<T>, tries = 5, wait = 1500): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await read();
    } catch (err) {
      if (n >= tries || (err as { code?: string })?.code !== 'unavailable') throw err;
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}
