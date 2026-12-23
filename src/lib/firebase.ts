/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import firebaseConfigData from '../../firebase-applet-config.json';

const metaEnv = (import.meta as any).env || {};

const envString = (key: string): string => {
  const val = metaEnv[key];
  return typeof val === 'string' ? val.trim() : '';
};

const envApiKey = envString('VITE_FIREBASE_API_KEY');
const envAuthDomain = envString('VITE_FIREBASE_AUTH_DOMAIN');
const envProjectId = envString('VITE_FIREBASE_PROJECT_ID');
const envStorageBucket = envString('VITE_FIREBASE_STORAGE_BUCKET');
const envMessagingSenderId = envString('VITE_FIREBASE_MESSAGING_SENDER_ID');
const envAppId = envString('VITE_FIREBASE_APP_ID');
const envDatabaseId = envString('VITE_FIREBASE_DATABASE_ID');

// Only apply VITE_FIREBASE_* overrides when they are validly formatted.
// If VITE_FIREBASE_API_KEY is set to a non-Firebase value (e.g. accidental text in Secrets),
// ignore all overrides together so firebase-applet-config.json is used cleanly.
const hasInvalidEnvApiKey = envApiKey.length > 0 && !envApiKey.startsWith('AIza');
const useEnv = !hasInvalidEnvApiKey;

const firebaseConfig = {
  apiKey: useEnv && envApiKey.startsWith('AIza') ? envApiKey : firebaseConfigData.apiKey,
  authDomain: useEnv && envAuthDomain.includes('.') ? envAuthDomain : firebaseConfigData.authDomain,
  projectId: useEnv && /^[a-z0-9-]+$/.test(envProjectId) && envProjectId.length >= 6
    ? envProjectId
    : firebaseConfigData.projectId,
  storageBucket: useEnv && envStorageBucket.includes('.') ? envStorageBucket : firebaseConfigData.storageBucket,
  messagingSenderId: useEnv && /^\d+$/.test(envMessagingSenderId) ? envMessagingSenderId : firebaseConfigData.messagingSenderId,
  appId: useEnv && envAppId.includes(':web:') ? envAppId : firebaseConfigData.appId
};

const app = initializeApp(firebaseConfig);

// Initialize Firestore using the specific database ID configured for this applet or from environment variables
const isValidEnvDbId = useEnv && (envDatabaseId === '(default)' || (envDatabaseId.length >= 10 && /^[a-z0-9-]+$/.test(envDatabaseId)));
const firestoreDbId = isValidEnvDbId ? envDatabaseId : (firebaseConfigData.firestoreDatabaseId || '(default)');
const db = getFirestore(app, firestoreDbId);

const auth = getAuth(app);

export { app, db, auth };

