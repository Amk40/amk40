import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  initializeAuth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const ADMIN_EMAIL = 'asadbdcom50@gmail.com';

export const IS_ADMIN_PORTAL =
  typeof window !== 'undefined' && /^\/admin(\/|$|\.html)/i.test(window.location.pathname);

const ADMIN_APP_NAME = 'amk40-admin-portal';

function initIsolatedApp() {
  if (IS_ADMIN_PORTAL) {
    const existing = getApps().find((a) => a.name === ADMIN_APP_NAME);
    return existing || initializeApp(firebaseConfig, ADMIN_APP_NAME);
  }
  const existingDefault = getApps().find((a) => a.name === '[DEFAULT]');
  return existingDefault || initializeApp(firebaseConfig);
}

const app = initIsolatedApp();
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = IS_ADMIN_PORTAL
  ? (() => {
      try {
        return initializeAuth(app, {
          persistence: browserSessionPersistence,
          popupRedirectResolver: browserPopupRedirectResolver,
        });
      } catch {
        return getAuth(app);
      }
    })()
  : getAuth(app);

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}
