import type { BoothSession, Problem } from '../hooks/useBoothSession'
import { TopLine } from './TopLine'

const COPY: Record<Problem, { title: string; body: string; retry?: string }> = {
  'bad-code': {
    title: 'No booth with that code',
    body: 'Double-check the code, or ask your person to send the link again. A booth closes when the host’s tab closes.',
    retry: 'Try that code again',
  },
  'room-full': {
    title: 'This booth is full',
    body: 'Two’s company: someone is already in there with the host. If that should be you, ask them to start a new booth.',
  },
  'broker-down': {
    title: 'Can’t reach the booth matchmaker',
    body: 'A free public service introduces your two browsers to each other. It couldn’t be reached. Check your internet and try again.',
    retry: 'Try again',
  },
  'connection-failed': {
    title: 'Couldn’t connect you two',
    body: 'Some networks (work or school Wi-Fi, especially) block direct connections. Try again, or switch one of you to mobile data.',
    retry: 'Try again',
  },
  unsupported: {
    title: 'This browser can’t run the booth',
    body: 'It needs live video between browsers. A recent Chrome, Safari, Firefox or Edge will do it.',
  },
  'host-left': {
    title: 'Your person closed the booth',
    body: 'Ask them to start a new one and send you the link.',
  },
}

export function ProblemScreen({ session }: { session: BoothSession }) {
  const { state, actions } = session
  const copy = COPY[state.problem ?? 'connection-failed']
  const retry = () => {
    if (state.role === 'guest' && state.code) actions.joinRoom(state.code)
    else actions.createRoom()
  }
  return (
    <main className="screen problem">
      <TopLine onLeave={actions.leave} leaveLabel="Back to the entrance" />
      <section className="panel white tape" role="alert">
        <h1 className="marker">{copy.title}</h1>
        <p>{copy.body}</p>
        <div className="button-row" style={{ justifyContent: 'center' }}>
          {copy.retry && (
            <button className="sketch-btn go" onClick={retry}>
              {copy.retry}
            </button>
          )}
          <button className="sketch-btn" onClick={actions.leave}>
            Back to the entrance
          </button>
        </div>
      </section>
    </main>
  )
}
