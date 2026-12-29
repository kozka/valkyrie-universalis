// The folder of the computer the open scenario is linked to (linked.ts): its sign in the workbench's bar, pressed to
// try again, and what is asked when both sides changed or something is gone from the folder. Not in Valkyrie.
import { useState } from 'react';
import { edi } from './text.ts';
import { Icon } from './Icon.tsx';
import type { Gone, Keep } from './linkPlan.ts';
import { useLinks, wake } from './linked.ts';

export function LinkSign({ root }: { root: string }) {
  const name = useLinks((s) => s.names.get(root.toLowerCase()));
  const state = useLinks((s) => s.state);
  const problem = useLinks((s) => s.problem);
  if (name === undefined) return null;
  const text = { linked: 'EDITOR_LINKED_TO', working: 'EDITOR_LINKED_TO', asleep: 'EDITOR_LINK_ASLEEP', waiting: 'EDITOR_LINK_WAITING', failed: 'EDITOR_LINK_BROKEN' }[state];
  const title = state === 'failed' ? problem : state === 'working' ? edi('EDITOR_LINK_WORKING') : edi(text, name);
  return (
    <button type="button" className={`editor-link-sign editor-link-${state}`} title={title} onClick={() => void wake(root)}>
      <Icon name={state === 'linked' || state === 'working' ? 'folder' : 'alert'} />
      <span>{edi(text, name)}</span>
    </button>
  );
}

function some(names: string[]): string {
  return names.slice(0, 6).join(', ') + (names.length > 6 ? '…' : '');
}

export function LinkAsk({ root }: { root: string }) {
  const linked = useLinks((s) => s.names.has(root.toLowerCase()));
  const asking = useLinks((s) => s.asking);
  const [keep, setKeep] = useState<Keep | null>(null);
  if (!linked || asking === null) return null;
  const { both, gone, canRemove } = asking;
  const answer = (how: { keep?: Keep; gone?: Gone } | null) => {
    setKeep(null);
    asking.answer(how);
  };
  // First one question, then the other
  const about = both.length > 0 && keep === null ? 'both' : 'gone';
  const kept = keep === null ? {} : { keep };
  const choose = (side: Keep) => (gone.length > 0 ? setKeep(side) : answer({ keep: side }));
  return (
    <p className="editor-draft" role="alert">
      <span>{about === 'both' ? edi('EDITOR_LINK_BOTH', some(both)) : edi('EDITOR_LINK_GONE', some(gone))}</span>
      {about === 'both' ? (
        <>
          <button type="button" className="button" onClick={() => choose('editor')}>
            {edi('EDITOR_LINK_KEEP_EDITOR')}
          </button>
          <button type="button" className="button" onClick={() => choose('folder')}>
            {edi('EDITOR_LINK_KEEP_FOLDER')}
          </button>
        </>
      ) : (
        <>
          <button type="button" className="button primary" onClick={() => answer({ ...kept, gone: 'write' })}>
            {edi('EDITOR_LINK_WRITE_AGAIN')}
          </button>
          {canRemove && (
            <button type="button" className="button" onClick={() => answer({ ...kept, gone: 'remove' })}>
              {edi('EDITOR_LINK_REMOVE_TOO')}
            </button>
          )}
        </>
      )}
      <button type="button" className="button" onClick={() => answer(null)}>
        {edi('EDITOR_LINK_LATER')}
      </button>
    </p>
  );
}
