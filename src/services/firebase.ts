import { initializeApp, getApps } from 'firebase/app'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { getDatabase } from 'firebase/database'
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId)
const app = firebaseConfigured ? (getApps().length ? getApps()[0] : initializeApp(config)) : null
export const database = app ? getDatabase(app) : null
export const auth = app ? getAuth(app) : null
export async function ensureIdentity() {
  if (!auth) throw new Error('Firebase не настроен. Добавьте параметры в .env.local.')
  return auth.currentUser ?? (await signInAnonymously(auth)).user
}
