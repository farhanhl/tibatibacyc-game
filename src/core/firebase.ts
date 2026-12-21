import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

export const INTERNAL_EMAIL_DOMAIN = 'accounts.tibatibacyc.local';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyDkJsw5UXOwqbHFWukkhs9RVRkaGuXsBPo',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'tibatibacyc-game.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'tibatibacyc-game',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'tibatibacyc-game.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '722451505507',
  appId: env.VITE_FIREBASE_APP_ID || '1:722451505507:web:9c7c61dfee8377d38f7356',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    experimentalAutoDetectLongPolling: true,
  });
} catch {
  try {
    firestoreInstance = initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    firestoreInstance = getFirestore(app);
  }
}

export const db: Firestore = firestoreInstance;
