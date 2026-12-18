import type { ExhibitCopy } from './types';

/** Same underlying collection copy as the existing physical lectern; no texture re-authoring. */
export function lecternCards(copy: Pick<ExhibitCopy, 'problem' | 'made' | 'interaction'>) {
  return [
    { heading: 'The problem', text: copy.problem },
    { heading: 'What was made', text: copy.made },
    { heading: 'What you can try', text: copy.interaction },
  ];
}
