import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneBrowserUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedPreview(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Converts a friendly storekeeper username or Colombian WhatsApp number
 * (e.g. "3132739519" or "donpepe") into a normalized Firebase Auth email.
 */
export function normalizeStoreUsername(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const clean = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '');
  return clean;
}

export function storeUsernameToAuthEmail(raw: string): string {
  const clean = normalizeStoreUsername(raw);
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}@tienda.apptiendo.app`;
}

export interface SignInResult {
  user: User | null;
  needsExternalBrowser?: boolean;
  errorMessage?: string;
}

export async function signInWithGoogle(): Promise<SignInResult> {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { user: null };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        user: null,
        needsExternalBrowser: true,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'Este dominio aún se está autorizando. Abre el enlace en el navegador o recarga en unos segundos.'
            : 'No se pudo abrir la ventana de Google aquí. Ábrelo en una pestaña del navegador para continuar.',
      };
    }
    return {
      user: null,
      errorMessage:
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.',
    };
  }
}

export async function signInStoreAccount(
  usernameOrPhone: string,
  password: string
): Promise<SignInResult> {
  const authEmail = storeUsernameToAuthEmail(usernameOrPhone);
  if (!authEmail || !password) {
    return {
      user: null,
      errorMessage: 'Ingresa tu usuario (o celular) y tu clave de acceso.',
    };
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, authEmail, password);
    return { user: cred.user };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      return {
        user: null,
        errorMessage:
          'Usuario o clave incorrectos. Verifica los datos que te entregó el administrador.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        user: null,
        errorMessage:
          'Demasiados intentos seguidos. Espera un minuto e intenta de nuevo.',
      };
    }
    return {
      user: null,
      errorMessage: 'No se pudo iniciar sesión. Intenta de nuevo en unos segundos.',
    };
  }
}

/**
 * Provisions a new storekeeper Firebase Auth account using an isolated secondary
 * Firebase App instance so the Admin's own Google session is never disrupted.
 */
export async function provisionStoreAuthAccount(
  usernameOrPhone: string,
  password: string
): Promise<{ uid: string; usuario: string; authEmail: string }> {
  const usuario = normalizeStoreUsername(usernameOrPhone);
  const authEmail = storeUsernameToAuthEmail(usuario);
  if (!usuario || usuario.length < 3) {
    throw new Error('El usuario o celular debe tener al menos 3 caracteres.');
  }
  if (!password || password.length < 6) {
    throw new Error('La clave debe tener al menos 6 caracteres.');
  }

  const secondaryName = `admin-prov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return { uid, usuario, authEmail };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        `El usuario "${usuario}" ya está registrado. Elige otro usuario o celular.`
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('La clave es muy débil. Usa al menos 6 caracteres.');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Usuario inválido. Usa solo letras, números o un correo válido.');
    }
    throw new Error(
      err instanceof Error ? err.message : 'No se pudo crear el usuario de la tienda.'
    );
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // ignore cleanup error
    }
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}
