const trim = (s) => (s || '').replace(/\/$/, '')
const EXTRACT_BASE = trim(import.meta.env.VITE_EXTRACT_API_BASE)
const CHECKIN_BASE = trim(import.meta.env.VITE_CHECKIN_API_BASE)

async function postForm(url, formData, { signal } = {}) {
  let res
  try {
    res = await fetch(url, { method: 'POST', body: formData, signal })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new Error('Could not reach the server. Is the backend running?')
  }

  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => ({})) : await res.text()

  if (!res.ok) {
    const message =
      (isJson && (body.error || body.message)) ||
      (typeof body === 'string' && body) ||
      `Request failed (${res.status})`
    throw new Error(message)
  }
  return body
}

function extensionFor(mimeType = '') {
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('mp4')) return 'm4a'
  if (mimeType.includes('wav')) return 'wav'
  return 'webm'
}

export function extractFromAudio(blob, options) {
  const form = new FormData()
  form.append('audio', blob, `recording.${extensionFor(blob.type)}`)
  return postForm(`${EXTRACT_BASE}/api/extract`, form, options)
}

export function submitCheckIn({ snapshot, details, recordingId }, options) {
  const form = new FormData()
  form.append('snapshot', snapshot, 'snapshot.jpg')
  for (const [key, value] of Object.entries(details ?? {})) form.append(key, value)
  if (recordingId != null) form.append('recording_id', String(recordingId))
  form.append('captured_at', new Date().toISOString())
  return postForm(`${CHECKIN_BASE}/checkin/submit`, form, options)
}
