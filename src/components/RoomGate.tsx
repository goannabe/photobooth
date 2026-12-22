import { type FormEvent, useState } from 'react'
import { formatRoomCode } from '../booth/roomCode'
import { TopLine } from './TopLine'
import { InkFrame } from './ink/InkFrame'
import { Hint, SketchButton } from './ink/parts'
import { PrivacyNote } from './PrivacyNote'

interface Props {
  initialCode: string
  onCreate: () => void
  onJoin: (code: string) => boolean
  onSolo: () => void
  onBack: () => void
}

/** The booth's instruction card: start a booth, join one, or try it alone. */
export function RoomGate({ initialCode, onCreate, onJoin, onSolo, onBack }: Props) {
  const [code, setCode] = useState(initialCode ? formatRoomCode(initialCode) : '')
  const [error, setError] = useState<string | null>(null)
  const invited = !!initialCode

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!onJoin(code)) setError('that code didn’t find a booth. it’s 8 letters and numbers, like ABCD-2345')
  }

  const join = (
    <form className="gate-row" onSubmit={submit} key="join">
      <label htmlFor="code" className="hand gate-q">
        {invited ? 'you’ve been invited in' : 'got a code from your person?'}
      </label>
      <div className="join-row">
        <input
          id="code"
          className="field-input code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setError(null)
          }}
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={120}
          aria-invalid={!!error}
          aria-describedby={error ? 'code-error' : undefined}
        />
        <SketchButton type="submit">join</SketchButton>
      </div>
      {error && (
        <p id="code-error" className="hand error-text" role="alert">
          {error}
        </p>
      )}
    </form>
  )

  const create = (
    <div className="gate-row" key="create">
      <p className="hand gate-q">{invited ? 'or start your own booth' : 'start a booth'}</p>
      <div className="gate-action">
        <SketchButton onClick={onCreate}>create a room</SketchButton>
        <Hint arrow="left">you get a code to send</Hint>
      </div>
    </div>
  )

  return (
    <main className="screen gate">
      <TopLine onLeave={onBack} leaveLabel="back" />
      <div className="gate-stage">
        <InkFrame seedKey="gate-card" className="gate-card" as="section" label="how to use this booth">
          <h1 className="hand gate-title">who’s coming in?</h1>
          {invited ? [join, create] : [create, join]}
          <div className="gate-row gate-solo">
            <p className="hand gate-q">on your own?</p>
            <div className="gate-action">
              <SketchButton variant="quiet" onClick={onSolo}>
                go solo
              </SketchButton>
              <Hint arrow="left">take every photo yourself</Hint>
            </div>
          </div>
        </InkFrame>
        <p className="hand gate-camera">next, your browser asks for your camera. it’s only used to take your photos.</p>
      </div>
      <PrivacyNote />
    </main>
  )
}
