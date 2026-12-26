// A panel heading's count, "(14)". F-063: the Margin look hides the parentheses (styles.css), so
// the heading's text and name stay the same in every look.
export function PanelCount({ count }: { count: string }): React.JSX.Element {
  return (
    <span data-panel-count="">
      <span data-paren="">(</span>
      {count}
      <span data-paren="">)</span>
    </span>
  )
}
