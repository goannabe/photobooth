import type { BoothSession } from '../hooks/useBoothSession'

export function PartnerGoneBanner({ session }: { session: BoothSession }) {
  const { state, actions } = session
  const anyShots = state.shots.some((s) => s.host || s.guest)
  return (
    <section className="panel banner" role="alert">
      <p>
        <strong>Your person left the booth.</strong> {anyShots ? 'Your photos so far are safe here.' : ''}
      </p>
      <div className="button-row">
        {anyShots && state.screen !== 'print' && (
          <button className="sketch-btn small go" onClick={actions.viewPartial}>
            See the strip so far
          </button>
        )}
        {state.role === 'host' && (
          <button className="sketch-btn small" onClick={actions.backToLobby}>
            Reopen the booth
          </button>
        )}
        <button className="sketch-btn small" onClick={actions.leave}>
          Start over
        </button>
      </div>
    </section>
  )
}
