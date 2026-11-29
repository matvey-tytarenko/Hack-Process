import { initializeApp, getApps } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInAnonymously, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { getDatabase } from 'firebase/database'
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId)
export const realtimeDatabaseConfigured = Boolean(config.databaseURL)
const app = firebaseConfigured ? (getApps().length ? getApps()[0] : initializeApp(config)) : null
// Do not let the SDK guess a default RTDB hostname. Realtime Database URLs
// include the instance's region and must be copied from the Firebase console.
export const database = app && config.databaseURL ? getDatabase(app, config.databaseURL) : null
export const auth = app ? getAuth(app) : null
export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) throw new Error('Firebase не настроен. Добавьте параметры в .env.local.')
  const provider = new GoogleAuthProvider()
  try {
    return (await signInWithPopup(auth, provider)).user
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
    if (code === 'auth/popup-blocked') {
      try { sessionStorage.setItem('hp-google-redirect-pending', 'true') } catch { /* The redirect can still proceed without this notice marker. */ }
      try {
        await signInWithRedirect(auth, provider)
      } catch (redirectError) {
        try { sessionStorage.removeItem('hp-google-redirect-pending') } catch { /* Ignore unavailable session storage. */ }
        throw redirectError
      }
      return null
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error('В Firebase не включён вход через Google. Открой Authentication → Sign-in method → Google и включи провайдер.')
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('Адрес сайта не разрешён в Firebase Authentication → Settings → Authorized domains.')
    }
    throw error
  }
}
export async function signOutUser() {
  if (!auth) return
  await signOut(auth)
}
export async function ensureIdentity() {
  if (!auth) throw new Error('Firebase не настроен. Добавьте параметры в .env.local.')
  if (auth.currentUser) return auth.currentUser
  try {
    return (await signInAnonymously(auth)).user
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
    if (code === 'auth/operation-not-allowed') {
      throw new Error('В Firebase отключён анонимный вход. Включи Authentication → Sign-in method → Anonymous и попробуй снова.')
    }
    if (code === 'auth/invalid-api-key' || code === 'auth/api-key-not-valid') {
      throw new Error('Firebase отклонил API key. Проверь, что .env.local содержит Web App config проекта hack-protocol.')
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('Адрес сайта не разрешён в Firebase Authentication → Settings → Authorized domains.')
    }
    throw error
  }
}
