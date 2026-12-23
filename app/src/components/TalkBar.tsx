import { useRef, type PointerEvent } from 'react'

export type TalkState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error'

interface TalkBarProps {
  state: TalkState
  heard: string
  typed: string
  onTyped: (value: string) => void
  onSubmitTyped: () => void
  onStartListen: () => void
  onStopListen: () => void
  onStopSpeaking: () => void
}

const HOLD_MS = 380

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="9" y="3.5" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 17v3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 12h12M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function statusCopy(state: TalkState, heard: string): string {
  switch (state) {
    case 'idle':
      return ''
    case 'listening':
      return heard.trim() || 'Listening…'
    case 'thinking':
      return heard.trim() ? `Working it out… ${heard.trim()}` : 'Working it out…'
    case 'speaking':
      return 'Speaking · tap to stop'
    case 'error':
      return "Couldn't hear that—try again"
    default: {
      const exhaustive: never = state
      return exhaustive
    }
  }
}

function voiceLabel(state: TalkState): string {
  switch (state) {
    case 'idle':
      return 'Talk to caddie'
    case 'listening':
      return 'Stop listening'
    case 'thinking':
      return 'Working it out'
    case 'speaking':
      return 'Stop speaking'
    case 'error':
      return 'Try talking again'
    default: {
      const exhaustive: never = state
      return exhaustive
    }
  }
}

export function TalkBar({
  state,
  heard,
  typed,
  onTyped,
  onSubmitTyped,
  onStartListen,
  onStopListen,
  onStopSpeaking,
}: TalkBarProps) {
  const downAtRef = useRef(0)
  const startedHereRef = useRef(false)
  const canSend = typed.trim().length > 0
  const showInput = state === 'idle' || state === 'error'
  const status = statusCopy(state, heard)

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    if (state === 'speaking') {
      onStopSpeaking()
      return
    }
    if (state === 'listening') {
      onStopListen()
      return
    }
    if (state === 'thinking') return
    downAtRef.current = Date.now()
    startedHereRef.current = true
    onStartListen()
  }

  function handlePointerUp() {
    if (!startedHereRef.current) return
    startedHereRef.current = false
    if (Date.now() - downAtRef.current >= HOLD_MS) onStopListen()
  }

  return (
    <form
      className={`talk-pill ${state}`}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmitTyped()
      }}
    >
      {showInput ? (
        <input
          value={typed}
          onChange={(event) => onTyped(event.target.value)}
          placeholder={state === 'error' ? "Couldn't hear that—try again" : 'Ask caddie…'}
          aria-label="Ask caddie"
          autoComplete="off"
        />
      ) : (
        <div className="talk-status" aria-live="polite">
          {state === 'listening' && (
            <span className="wave" aria-hidden="true">
              <i /><i /><i /><i /><i />
            </span>
          )}
          <span>{status}</span>
        </div>
      )}
      {canSend && showInput && (
        <button type="submit" className="send-btn" aria-label="Send">
          <SendIcon />
        </button>
      )}
      <button
        type="button"
        className={`voice-btn ${state}`}
        aria-label={voiceLabel(state)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <span className="orb">{state === 'listening' || state === 'speaking' ? <StopIcon /> : <MicIcon />}</span>
      </button>
    </form>
  )
}
