import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// FIREBASE CONNECTION (Google login + Firestore database)
// Paste the config from: Firebase console -> Project settings -> Your apps -> Web app.
// These values are public by design. The Firestore security rules
// (firestore.rules) are what keep each user's data private.
const firebaseConfig = {
  apiKey: 'AIzaSyAIiAMJR95OVFKkPLnLt1x7tLAMsHg8CtM',
  authDomain: 'careerlens-f1720.firebaseapp.com',
  projectId: 'careerlens-f1720',
  storageBucket: 'careerlens-f1720.firebasestorage.app',
  messagingSenderId: '195476605844',
  appId: '1:195476605844:web:088a3286738a28bc98dd81'
}

// Until the config is filled in, the app works without login
const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

const app = configured ? initializeApp(firebaseConfig) : null

export const auth = app ? getAuth(app) : null
export const db = app ? getFirestore(app) : null
