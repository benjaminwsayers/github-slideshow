export function speechRecognitionAvailable(): boolean {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
}

export function createRecognizer(): SpeechRecognition | null {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Ctor) return null
  const recognition = new Ctor()
  recognition.lang = 'en-GB'
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1
  return recognition
}

export function speak(text: string, muted: boolean, onend?: () => void): void {
  if (muted || !text) {
    onend?.()
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-GB'
  utterance.rate = 1.02
  utterance.onend = () => onend?.()
  utterance.onerror = () => onend?.()
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking(): void {
  window.speechSynthesis.cancel()
}
