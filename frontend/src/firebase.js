import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// FIREBASE CONNECTION (Google login + Firestore database)
// Paste the config from: Firebase console -> Project settings -> Your apps -> Web app.
// These values are public by design. The Firestore security rules
// (firestore.rules) are what keep each user's data private.
const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
}

// Until the config is filled in, the app works without login
const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

const app = configured ? initializeApp(firebaseConfig) : null

export const auth = app ? getAuth(app) : null
export const db = app ? getFirestore(app) : null
