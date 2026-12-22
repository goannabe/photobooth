/** Short, honest privacy note, handwritten like a note taped inside the booth. */
export function PrivacyNote() {
  return (
    <p className="privacy hand">
      <svg width="18" height="20" viewBox="0 0 24 26" aria-hidden="true">
        <path d="M6.5 12 L 17.6 11.8 L 18 23 L 6.2 23.2 Z M8.5 12 Q 8 5, 12.2 4.9 Q 16 5, 15.6 11.9" />
      </svg>
      <span>
        your photos go directly between your two browsers. nothing is uploaded or saved. anyone with your room code can try to
        join, so share it privately.
      </span>
    </p>
  )
}
