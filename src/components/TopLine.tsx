import { APP_NAME } from '../appName'

/** Small letter-spaced line at the top of every booth screen. */
export function TopLine({ onLeave, leaveLabel = 'leave booth', middle }: { onLeave: () => void; leaveLabel?: string; middle?: string }) {
  return (
    <header className="topline">
      <span className="label">{APP_NAME.toLowerCase()}</span>
      {middle && <span className="label topline-mid">{middle}</span>}
      <button type="button" className="label label-btn" onClick={onLeave}>
        {leaveLabel}
      </button>
    </header>
  )
}
