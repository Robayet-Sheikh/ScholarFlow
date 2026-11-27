import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import calendarOAuthConfig from '../../firebase-applet-config.json';

// Provisioned Firebase project for Firestore & Primary Account Auth
const FIRESTORE_APP_CONFIG = {
  projectId: 'commanding-hash-cv0ns',
  appId: '1:508056993545:web:95ea62d005369d23459dd8',
  apiKey: 'AIzaSyAF1v5_Gae6c3SSvPual70J-TEnzJUYtuQ',
  authDomain: 'commanding-hash-cv0ns.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-75e98712-a306-4e63-812d-aecba43551eb',
  storageBucket: 'commanding-hash-cv0ns.firebasestorage.app',
  messagingSenderId: '508056993545',
};

const existingPrimary = getApps().find((a) => a.name === '[DEFAULT]');
export const app = existingPrimary ?? initializeApp(FIRESTORE_APP_CONFIG);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    FIRESTORE_APP_CONFIG.firestoreDatabaseId
  );
} catch {
  firestoreInstance = getFirestore(app, FIRESTORE_APP_CONFIG.firestoreDatabaseId);
}

export const db = firestoreInstance;
export const auth = getAuth(app);

// Secondary Firebase app configured via set_up_oauth for Google Calendar access
const existingCalendarApp = getApps().find((a) => a.name === 'calendarOAuth');
const calendarApp = existingCalendarApp ?? initializeApp(calendarOAuthConfig, 'calendarOAuth');
const calendarAuth = getAuth(calendarApp);

const primaryProvider = new GoogleAuthProvider();
const calendarProvider = new GoogleAuthProvider();
calendarProvider.addScope('https://www.googleapis.com/auth/calendar.events');

// In-memory only OAuth token cache for Google Calendar (never persisted to localStorage)
let cachedCalendarToken: string | null = null;
let isSigningInCalendar = false;

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore operating in offline persistence mode.');
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInPrimaryAccount(): Promise<User> {
  const result = await signInWithPopup(auth, primaryProvider);
  return result.user;
}

export async function signOutPrimaryAccount(): Promise<void> {
  await signOut(auth);
  cachedCalendarToken = null;
  try {
    await signOut(calendarAuth);
  } catch {
    // Ignore secondary signout errors
  }
}

export function initCalendarAuthListener(
  onReady: (token: string) => void,
  onClear: () => void
) {
  return onAuthStateChanged(calendarAuth, (user) => {
    if (user && cachedCalendarToken) {
      onReady(cachedCalendarToken);
    } else if (!isSigningInCalendar) {
      cachedCalendarToken = null;
      onClear();
    }
  });
}

export async function connectGoogleCalendar(): Promise<string> {
  try {
    isSigningInCalendar = true;
    const result = await signInWithPopup(calendarAuth, calendarProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Calendar access token.');
    }
    cachedCalendarToken = credential.accessToken;
    return cachedCalendarToken;
  } finally {
    isSigningInCalendar = false;
  }
}

export function getCachedCalendarToken(): string | null {
  return cachedCalendarToken;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  cachedCalendarToken = null;
  await signOut(calendarAuth);
}
