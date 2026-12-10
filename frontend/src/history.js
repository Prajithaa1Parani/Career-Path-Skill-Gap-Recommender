import { GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth'
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query,
  serverTimestamp, writeBatch
} from 'firebase/firestore'
import { auth, db } from './firebase'

// SAVED HISTORY (Firestore)
// Everything lives under users/{uid}/..., and the security rules only
// let a signed-in user reach their own folder.
//
// users/{uid}/analyses/{id}              one saved analysis
// users/{uid}/analyses/{id}/messages/*   AI advisor chat
// users/{uid}/analyses/{id}/resume/{n}   the uploaded PDF, in pieces

// Firestore documents max out at 1 MB, so a PDF (up to 2 MB) is
// stored as base64 pieces of this size
const PIECE_SIZE = 700_000

export function signInWithGoogle() {
  return signInWithPopup(auth, new GoogleAuthProvider())
}

export function signOut() {
  return firebaseSignOut(auth)
}

function analysesOf(uid) {
  return collection(db, 'users', uid, 'analyses')
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function toEntry(snapshot) {
  const data = snapshot.data()
  return {
    id: snapshot.id,
    created_at: data.createdAt?.toDate?.() ?? new Date(),
    source: data.source,
    input_text: data.inputText ?? null,
    file_name: data.fileName ?? null,
    resume_pieces: data.resumePieces ?? 0,
    result: data.result
  }
}

// Saves one analysis; for a PDF the file is stored with it
export async function saveAnalysis({ userId, source, inputText, file, result }) {
  const pieces = []

  if (file) {
    const base64 = await fileToBase64(file)
    for (let i = 0; i < base64.length; i += PIECE_SIZE) {
      pieces.push(base64.slice(i, i + PIECE_SIZE))
    }
  }

  const ref = await addDoc(analysesOf(userId), {
    createdAt: serverTimestamp(),
    source,
    inputText: inputText ? inputText.slice(0, 5000) : null,
    fileName: file ? file.name.slice(0, 255) : null,
    resumePieces: pieces.length,
    result
  })

  // One piece per write keeps each batch under Firestore's size limit
  for (let i = 0; i < pieces.length; i++) {
    const batch = writeBatch(db)
    batch.set(doc(ref, 'resume', String(i)), { data: pieces[i] })
    await batch.commit()
  }

  return toEntry(await getDoc(ref))
}

export async function listAnalyses() {
  const uid = auth.currentUser.uid
  const snapshot = await getDocs(query(analysesOf(uid), orderBy('createdAt', 'desc'), limit(50)))
  return snapshot.docs.map(toEntry)
}

// Deletes the analysis together with its chat and stored PDF
export async function deleteAnalysis(entry) {
  const ref = doc(analysesOf(auth.currentUser.uid), entry.id)
  const children = [
    ...(await getDocs(collection(ref, 'messages'))).docs,
    ...(await getDocs(collection(ref, 'resume'))).docs
  ]

  for (const child of children) await deleteDoc(child.ref)
  await deleteDoc(ref)
}

// Rebuilds the stored PDF and returns a local link the browser can open
export async function getResumeUrl(entry) {
  const ref = doc(analysesOf(auth.currentUser.uid), entry.id)
  const parts = []

  for (let i = 0; i < entry.resume_pieces; i++) {
    const piece = await getDoc(doc(ref, 'resume', String(i)))
    parts.push(piece.data().data)
  }

  const bytes = Uint8Array.from(atob(parts.join('')), (c) => c.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
}

export async function loadChat(analysisId) {
  const ref = doc(analysesOf(auth.currentUser.uid), analysisId)
  const snapshot = await getDocs(collection(ref, 'messages'))

  // Sorted here instead of in the query, so no extra Firestore index is needed
  return snapshot.docs
    .map((d) => d.data())
    .sort((a, b) =>
      (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0) || a.order - b.order
    )
    .map((m) => ({ role: m.role, text: m.text }))
}

export async function saveChatMessages(analysisId, messages) {
  const ref = doc(analysesOf(auth.currentUser.uid), analysisId)
  const batch = writeBatch(db)

  messages.forEach((m, order) => {
    batch.set(doc(collection(ref, 'messages')), {
      role: m.role,
      text: m.text,
      order,
      createdAt: serverTimestamp()
    })
  })

  await batch.commit()
}
