import { CheerLayer } from './components/CheerLayer'
import { Entrance } from './components/Entrance'
import { PrintMoment } from './components/PrintMoment'
import { ProblemScreen } from './components/ProblemScreen'
import { RoomGate } from './components/RoomGate'
import { SetupPanel } from './components/SetupPanel'
import { Stage } from './components/Stage'
import { InkBoil } from './components/ink/InkBoil'
import { useBoothSession } from './hooks/useBoothSession'
import { useCamera } from './hooks/useCamera'

export default function App() {
  const camera = useCamera()
  const session = useBoothSession(camera)
  const { state, actions } = session

  let screen
  switch (state.screen) {
    case 'entrance':
      screen = <Entrance onEnter={actions.enter} />
      break
    case 'gate':
      screen = (
        <RoomGate
          initialCode={state.joinCode}
          onCreate={actions.createRoom}
          onJoin={actions.joinRoom}
          onSolo={actions.startSolo}
          onBack={actions.toEntrance}
        />
      )
      break
    case 'lobby':
      screen = <SetupPanel session={session} camera={camera} />
      break
    case 'shoot':
      screen = <Stage session={session} camera={camera} />
      break
    case 'print':
      screen = <PrintMoment session={session} />
      break
    case 'problem':
      screen = <ProblemScreen session={session} />
      break
  }

  return (
    <>
      <InkBoil />
      {/* key: each screen change replays the paper-slide entrance */}
      <div key={state.screen}>{screen}</div>
      <CheerLayer cheers={state.cheers} onDone={actions.cheerDone} />
    </>
  )
}
