import type { Cheer } from '../hooks/useBoothSession'
import { DoodleSvg } from './Doodle'

/** Hearts / claps / stars floating up both screens. Positions derive from the id so they don't jump on re-render. */
export function CheerLayer({ cheers, onDone }: { cheers: Cheer[]; onDone: (id: number) => void }) {
  return (
    <div className="cheer-layer" aria-hidden="true">
      {cheers.map((c) => {
        const left = 8 + ((c.id * 37) % 80)
        const drift = ((c.id * 53) % 120) - 60
        const style = { left: `${left}%`, ['--drift' as string]: `${drift}px` }
        return (
          <div key={c.id} className="cheer" style={style} onAnimationEnd={() => onDone(c.id)}>
            <DoodleSvg id={c.kind} ink />
            {!c.mine && <span className="from">from them</span>}
          </div>
        )
      })}
    </div>
  )
}
