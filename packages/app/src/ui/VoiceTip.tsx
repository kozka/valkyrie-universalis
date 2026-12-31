// The note of ui/voiceTip.ts, with the way to another voice. Not in Valkyrie.
import { useEffect } from 'react';
import { openQuickOptions } from '../play/QuickOptions.tsx';
import { uni } from './text.ts';
import { closeVoiceTip, useVoiceTip } from './voiceTip.ts';

const SHOWN_MS = 20_000;

export function VoiceTip() {
  const tip = useVoiceTip();
  useEffect(() => {
    if (tip === null) return;
    const timer = setTimeout(() => closeVoiceTip(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [tip]);
  if (tip === null) return null;
  return (
    <div className="notice voice-tip" role="status">
      <p>{uni(`VOICE_TIP_${tip}`)}</p>
      <button
        type="button"
        className="button primary"
        onClick={() => {
          closeVoiceTip(false);
          openQuickOptions();
          // It is the last of the options
          setTimeout(() => {
            const voice = document.getElementById('voice');
            voice?.scrollIntoView({ block: 'center' });
            voice?.focus();
          }, 50);
        }}
      >
        {uni('VOICE_TIP_CHANGE')}
      </button>
      <button type="button" className="button" onClick={() => closeVoiceTip(true)}>
        {uni('VOICE_TIP_OK')}
      </button>
    </div>
  );
}
