/**
 * Renders the pipeline's lightweight markup:
 *   paragraphs (blank line), "## heading", "– list item",
 *   *italic*, [label](ref:GEN.1.1) scripture links.
 */
import { Fragment, type ReactNode } from 'react';

const INLINE = /\[([^\]]+)\]\(ref:([^)]+)\)|\*([^*\n]+)\*/g;

type RefProps = { onRef?: (ref: string) => void; canOpen?: (ref: string) => boolean };

function inline(text: string, { onRef, canOpen }: RefProps): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  INLINE.lastIndex = 0;
  while ((m = INLINE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      const ref = m[2];
      out.push(
        onRef && (canOpen?.(ref) ?? true) ? (
          <button key={k++} type="button" onClick={() => onRef(ref)} className="text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent">
            {m[1]}
          </button>
        ) : (
          <span key={k++} className="text-accent">{m[1]}</span>
        ),
      );
    } else out.push(<em key={k++}>{m[3]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markup({ text, onRef, canOpen, className = '' }: { text: string; className?: string } & RefProps) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className={`prose-body ${className}`}>
      {blocks.map((b, i) => {
        if (b.startsWith('## ')) return <h4 key={i} className="mt-5 mb-1 font-semibold text-ink">{inline(b.slice(3), { onRef, canOpen })}</h4>;
        const lines = b.split('\n');
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l, { onRef, canOpen })}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** Plain text (for search / previews). */
export const stripMarkup = (s: string) => s.replace(/\[([^\]]*)\]\(ref:[^)]*\)/g, '$1').replace(/\*/g, '').replace(/^## /gm, '');
