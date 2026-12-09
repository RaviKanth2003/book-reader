// F-033: the Library's decorative art layer for the Japanese look. One inline SVG, behind the
// Library's content. Each theme shows its own motif groups (styles.css, `[data-art]` rules); the
// whole layer fades with --art-opacity. Only the art inks (currentColor = --text, --accent,
// --coral) are used: no bitmap, filter, animation or outside reference (spec AC-7).

/** A five-petal blossom petal, tip at the origin. */
const PETAL = 'M0 0C-5-5-6.5-12-3-17L0-14.5 3-17C6.5-12 5-5 0 0Z'

function Petal({ x, y, turn, scale, opacity }: { x: number; y: number; turn: number; scale: number; opacity: number }) {
  return <path d={PETAL} transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`} opacity={opacity} />
}

export function LibraryArt(): React.JSX.Element {
  return (
    <svg
      data-art-layer=""
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 400 250"
      preserveAspectRatio="xMidYMax slice"
      className="pointer-events-none absolute inset-0 size-full"
      style={{ color: 'var(--text)', opacity: 'var(--art-opacity)' }}
    >
      <defs>
        <pattern id="art-fibres" width="120" height="120" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth=".7" strokeLinecap="round">
            <path d="M8 20c14-6 26-4 40 2M60 8c10 8 22 10 34 6M20 70c12 4 26 2 38-6M84 60c10-6 22-6 30 2M40 104c8-8 20-10 32-6M96 104c8 2 14 0 20-4" />
          </g>
          <g fill="currentColor">
            <circle cx="46" cy="76" r=".9" />
            <circle cx="84" cy="58" r=".7" />
            <circle cx="16" cy="36" r=".7" />
            <circle cx="110" cy="12" r=".8" />
          </g>
        </pattern>
        <pattern id="art-waves" width="40" height="20" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="var(--accent)" strokeWidth="1">
            <circle cx="0" cy="0" r="20" />
            <circle cx="0" cy="0" r="15" />
            <circle cx="0" cy="0" r="10" />
            <circle cx="0" cy="0" r="5" />
            <circle cx="40" cy="0" r="20" />
            <circle cx="40" cy="0" r="15" />
            <circle cx="40" cy="0" r="10" />
            <circle cx="40" cy="0" r="5" />
            <circle cx="20" cy="10" r="20" />
            <circle cx="20" cy="10" r="15" />
            <circle cx="20" cy="10" r="10" />
            <circle cx="20" cy="10" r="5" />
            <circle cx="0" cy="20" r="20" />
            <circle cx="0" cy="20" r="15" />
            <circle cx="0" cy="20" r="10" />
            <circle cx="0" cy="20" r="5" />
            <circle cx="40" cy="20" r="20" />
            <circle cx="40" cy="20" r="15" />
            <circle cx="40" cy="20" r="10" />
            <circle cx="40" cy="20" r="5" />
          </g>
        </pattern>
        <pattern id="art-asanoha" width="40" height="69.28" patternUnits="userSpaceOnUse" patternTransform="scale(.62)">
          <path
            d="M0 0L40 0M0 34.64L40 34.64M0 69.28L40 69.28M0 0L40 69.28M40 0L0 69.28M0 0L0 69.28M40 0L40 69.28M20 11.55L0 0M20 11.55L40 0M20 11.55L20 34.64M20 57.74L20 34.64M20 57.74L0 69.28M20 57.74L40 69.28M0 23.09L20 34.64M40 23.09L20 34.64M0 46.19L20 34.64M40 46.19L20 34.64"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        </pattern>
        <linearGradient id="art-dusk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--coral)" stopOpacity=".6" />
          <stop offset=".55" stopColor="var(--coral)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Washi & Sumi (Light) */}
      <g data-art="fibres">
        <rect width="400" height="250" fill="url(#art-fibres)" opacity=".7" />
      </g>
      <g data-art="hills" fill="currentColor">
        <path opacity=".5" d="M0 178C40 158 70 138 110 153c40 15 60-25 105-15 45 10 75 35 115 20 30-10 55 2 70-5V250H0Z" />
        <path opacity=".9" d="M0 232c60-13 120-3 180-9 70-8 140 10 220-2V250H0Z" />
      </g>
      <g data-art="ring" fill="none" stroke="var(--accent)" strokeLinecap="round">
        <circle cx="330" cy="58" r="32" strokeWidth="8" strokeDasharray="172 40" transform="rotate(-72 330 58)" opacity=".8" />
        <circle cx="330" cy="58" r="26.5" strokeWidth="1.2" strokeDasharray="120 60" transform="rotate(-40 330 58)" opacity=".9" />
      </g>

      {/* Aizome Night (Dark) */}
      <g data-art="waves">
        <rect y="120" width="400" height="130" fill="url(#art-waves)" opacity=".8" />
      </g>
      <g data-art="moon">
        <circle cx="338" cy="50" r="27" fill="var(--text)" opacity=".9" />
        <circle cx="338" cy="50" r="36" fill="none" stroke="var(--text)" strokeWidth=".8" opacity=".8" />
      </g>
      <g data-art="asanoha">
        <rect width="200" height="110" fill="url(#art-asanoha)" opacity=".7" />
      </g>

      {/* Sakura Dusk (Sepia) */}
      <g data-art="dusk">
        <rect width="400" height="250" fill="url(#art-dusk-sky)" />
        <circle cx="150" cy="46" r="30" fill="var(--coral)" opacity=".8" />
      </g>
      <g data-art="mist" fill="currentColor">
        <rect x="84" y="54" width="150" height="10" rx="5" opacity=".5" />
        <rect x="150" y="69" width="110" height="8" rx="4" opacity=".4" />
        <rect x="240" y="216" width="190" height="12" rx="6" opacity=".5" />
        <rect x="170" y="233" width="150" height="9" rx="4.5" opacity=".4" />
        <rect x="-20" y="228" width="130" height="9" rx="4.5" opacity=".4" />
      </g>
      <g data-art="branch" fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M410 20C360 30 330 60 290 70S230 90 200 120" strokeWidth="2" opacity=".6" />
        <path d="M300 66C290 56 276 52 262 56M250 94C244 108 232 114 220 114" strokeWidth="1.2" opacity=".5" />
      </g>
      <g data-art="petals" fill="var(--coral)">
        <Petal x={205} y={128} turn={130} scale={0.6} opacity={0.9} />
        <Petal x={160} y={170} turn={200} scale={0.55} opacity={0.8} />
        <Petal x={248} y={160} turn={80} scale={0.5} opacity={0.8} />
        <Petal x={130} y={236} turn={160} scale={0.6} opacity={0.8} />
        <Petal x={352} y={206} turn={250} scale={0.5} opacity={0.8} />
        <Petal x={14} y={214} turn={140} scale={0.55} opacity={0.8} />
        <Petal x={384} y={220} turn={100} scale={0.55} opacity={0.8} />
      </g>
    </svg>
  )
}
