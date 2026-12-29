// The order of the editor's drop-down lists: by what each choice reads, whatever its case, with Event2 before Event10.
// Not in Valkyrie, whose windows list the content and the scenario as their files do.

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** None, a new one and a number to type: what a list offers besides its names stays first, as it comes. */
function isFirst(value: string): boolean {
  return value === '' || value === '{NUMBER}' || /^\{NEW(:\w+)?\}$/.test(value);
}

export function alphabetical<T>(choices: T[], valueOf: (choice: T) => string, labelOf: (value: string) => string = (value) => value): T[] {
  const keyed = choices.map((choice) => ({ choice, first: isFirst(valueOf(choice)), label: labelOf(valueOf(choice)) }));
  keyed.sort((a, b) => Number(b.first) - Number(a.first) || (a.first ? 0 : collator.compare(a.label, b.label)));
  return keyed.map((k) => k.choice);
}
