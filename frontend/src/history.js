import { supabase, RESUME_BUCKET } from './supabase'

// SAVED HISTORY
// Everything here runs as the signed-in user. The database only lets
// them touch their own rows and files (see supabase/schema.sql).

export function signInWithGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  })
}

export function signOut() {
  return supabase.auth.signOut()
}

// Saves one analysis. For a PDF, the file goes to private storage first.
export async function saveAnalysis({ userId, source, inputText, file, result }) {
  let resumePath = null

  if (file) {
    resumePath = `${userId}/${crypto.randomUUID()}.pdf`

    const { error } = await supabase.storage
      .from(RESUME_BUCKET)
      .upload(resumePath, file, { contentType: 'application/pdf' })

    if (error) throw error
  }

  const { data, error } = await supabase
    .from('analyses')
    .insert({
      source,
      input_text: inputText ? inputText.slice(0, 5000) : null,
      file_name: file ? file.name.slice(0, 255) : null,
      resume_path: resumePath,
      result
    })
    .select('id, created_at, source, input_text, file_name, resume_path, result')
    .single()

  if (error) {
    // Do not leave an orphan PDF behind if the row could not be saved
    if (resumePath) await supabase.storage.from(RESUME_BUCKET).remove([resumePath])
    throw error
  }

  return data
}

export async function listAnalyses() {
  const { data, error } = await supabase
    .from('analyses')
    .select('id, created_at, source, input_text, file_name, resume_path, result')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) throw error
  return data
}

// Deletes the analysis (its chat goes with it) and its stored PDF
export async function deleteAnalysis(entry) {
  const { error } = await supabase.from('analyses').delete().eq('id', entry.id)
  if (error) throw error

  if (entry.resume_path) {
    await supabase.storage.from(RESUME_BUCKET).remove([entry.resume_path])
  }
}

// A short-lived private link to the user's own PDF
export async function getResumeUrl(path) {
  const { data, error } = await supabase.storage
    .from(RESUME_BUCKET)
    .createSignedUrl(path, 60)

  if (error) throw error
  return data.signedUrl
}

export async function loadChat(analysisId) {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('role, text')
    .eq('analysis_id', analysisId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw error
  return data
}

export async function saveChatMessages(analysisId, messages) {
  const { error } = await supabase
    .from('chat_messages')
    .insert(messages.map((m) => ({ analysis_id: analysisId, role: m.role, text: m.text })))

  if (error) throw error
}
