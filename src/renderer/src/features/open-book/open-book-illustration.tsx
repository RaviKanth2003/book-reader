// The empty state's open book (ui-design skill): an inline SVG drawn only with token colors, so
// it follows the theme.

export function OpenBookIllustration({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true" focusable="false" className={className}>
      {/* The desk shadow. */}
      <ellipse cx="80" cy="110" rx="62" ry="6" className="fill-accent-soft" />
      {/* The cover, a little wider than the pages. */}
      <path
        d="M80 34 C 58 22, 30 20, 10 26 L 10 102 C 30 96, 58 98, 80 110 C 102 98, 130 96, 150 102 L 150 26 C 130 20, 102 22, 80 34 Z"
        className="fill-accent"
      />
      {/* The two pages. */}
      <path
        d="M78 32 C 60 21, 36 19, 18 24 L 18 96 C 36 91, 60 93, 78 104 Z"
        className="fill-accent-soft"
      />
      <path
        d="M82 32 C 100 21, 124 19, 142 24 L 142 96 C 124 91, 100 93, 82 104 Z"
        className="fill-accent-soft"
      />
      {/* Lines of text. */}
      <g className="fill-accent" opacity="0.35">
        <rect x="28" y="38" width="38" height="4" rx="2" />
        <rect x="28" y="50" width="42" height="4" rx="2" />
        <rect x="28" y="62" width="34" height="4" rx="2" />
        <rect x="28" y="74" width="40" height="4" rx="2" />
        <rect x="94" y="38" width="38" height="4" rx="2" />
        <rect x="90" y="50" width="42" height="4" rx="2" />
        <rect x="96" y="62" width="36" height="4" rx="2" />
      </g>
      {/* A coral bookmark and a small sparkle. */}
      <path d="M112 22 L 124 22 L 124 48 L 118 42 L 112 48 Z" className="fill-coral" />
      <path
        d="M140 6 L 142.5 12.5 L 149 15 L 142.5 17.5 L 140 24 L 137.5 17.5 L 131 15 L 137.5 12.5 Z"
        className="fill-coral"
      />
    </svg>
  )
}
