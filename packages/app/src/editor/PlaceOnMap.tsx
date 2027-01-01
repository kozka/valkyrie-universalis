// Where an event or a monster place is on the board, and the button that puts it there: an event's goes with what its
// place is for (EventPanel.tsx), a monster place's at the top of its panel (Properties.tsx).
import { QuestData, floatToString } from '@universalis/engine';
import { Icon } from './Icon.tsx';
import { useEditor } from './editorState.ts';
import { isLocked } from './session.ts';
import { edi } from './text.ts';

/** An event with a place on the board (EditorComponentEvent.AddPosition): where the camera goes or what is highlighted. */
export function located(component: QuestData.QuestComponent): component is QuestData.Event {
  if (!(component instanceof QuestData.Event) || component instanceof QuestData.UI || component instanceof QuestData.Puzzle) return false;
  // A token and a door are where the map draws them, and are dragged there
  if (component instanceof QuestData.Token || component instanceof QuestData.Door) return false;
  return component.locationSpecified || component.minCam || component.maxCam;
}

/** A press on the map puts it there, as Valkyrie's Position button does. Without a label, it goes on from the row before it. */
// Valkyrie: EditorComponent.cs EditorComponent.GetPosition
export function PlaceOnMap({ component, label }: { component: QuestData.Event | QuestData.MPlace; label?: string }) {
  const placing = useEditor((s) => s.placing) === component.sectionName;
  return (
    <div className="editor-row-field editor-place">
      <span>{label}</span>
      <span className="editor-inline">
        <code>
          {floatToString(component.location.x)}, {floatToString(component.location.y)}
        </code>
        <button type="button" className="button" aria-pressed={placing} disabled={isLocked(component.sectionName)} onClick={() => useEditor.setState({ placing: placing ? null : component.sectionName })}>
          <Icon name="locate" /> {edi(placing ? 'EDITOR_PLACING' : 'EDITOR_PLACE_ON_MAP')}
        </button>
      </span>
    </div>
  );
}
