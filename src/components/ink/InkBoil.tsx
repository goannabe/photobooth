/**
 * "Line boil": the hand-drawn jitter of animated sketches. One shared SVG
 * filter nudges the ink lines with noise whose seed steps a few times a
 * second, so outlines shimmer like redrawn frames. Applied in CSS
 * (`filter: url(#ink-boil)`) to line work only, never to photos or video.
 * Reduced motion drops the filter entirely (see booth.css).
 */
export function InkBoil() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <filter id="ink-boil" x="-4%" y="-4%" width="108%" height="108%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="1" result="noise">
          <animate attributeName="seed" values="1;4;7;10" dur="0.56s" calcMode="discrete" repeatCount="indefinite" />
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
