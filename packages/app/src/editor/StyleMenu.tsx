// The menu of the text formats (textStyles.ts) in a text's tools (RichField.tsx): each one's name, and its look as a
// game shows it. Not in Valkyrie.
import { useRef } from 'react';
import { EventManager } from '@universalis/engine';
import { RichText } from '../ui/RichText.tsx';
import { usePopup } from './Colours.tsx';
import { edi } from './text.ts';
import { TEXT_STYLES, type TextStyle } from './textStyles.ts';

/** What a format writes, with the game's symbols in place of their codes, as a game shows it. */
export function styleLook(style: TextStyle): string {
  const symbols = EventManager.getCharacterMap(true, true) ?? new Map<string, string>();
  return style
    .write()
    .join('')
    .replace(/\{[A-Za-z0-9_]+\}/g, (code) => symbols.get(code) ?? code);
}

interface StyleMenuProps {
  /** The element it opens under. */
  anchor: HTMLElement;
  /** Whether the text has several lines, where the formats of their own line go too. */
  multiline: boolean;
  /** The formats it offers (textStyles.ts stylesFor); all of TEXT_STYLES by default. */
  styles?: readonly TextStyle[];
  onPick: (style: TextStyle) => void;
  onClose: () => void;
}

export function StyleMenu({ anchor, multiline, styles = TEXT_STYLES, onPick, onClose }: StyleMenuProps) {
  const box = useRef<HTMLDivElement>(null);
  const at = usePopup(anchor, box, onClose);
  return (
    <div className="editor-palette editor-styles" ref={box} style={at} role="menu" aria-label={edi('EDITOR_STYLES')} onMouseDown={(e) => e.preventDefault()}>
      {styles.filter((s) => multiline || s.block !== true).map((s) => (
        <button key={s.id} type="button" role="menuitem" className="editor-style" data-style={s.id} onClick={() => onPick(s)}>
          <span className="editor-style-name">{edi('EDITOR_STYLE_' + s.id)}</span>
          <span className="editor-style-look" aria-hidden="true">
            <RichText text={styleLook(s).replace(/\n/g, ' ')} />
          </span>
        </button>
      ))}
    </div>
  );
}
