import type { ReactNode } from 'react';
import type { StressMode } from '../types';
import { stripStress } from '../lib/text';

/** Renders Russian text with stress marks: acute sign, coloured vowel, or hidden. */
export function Stressed({ text, mode = 'mark' }: { text: string; mode?: StressMode }) {
  if (mode === 'off') return <>{stripStress(text)}</>;
  if (mode === 'mark' || !text.includes('\u0301')) return <>{text}</>;
  const out: ReactNode[] = [];
  let buf = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i + 1] === '\u0301') {
      if (buf) out.push(buf);
      buf = '';
      out.push(
        <span key={i} className="stress-vowel">
          {text[i]}
          {'\u0301'}
        </span>,
      );
      i++;
    } else buf += text[i];
  }
  if (buf) out.push(buf);
  return <>{out}</>;
}
