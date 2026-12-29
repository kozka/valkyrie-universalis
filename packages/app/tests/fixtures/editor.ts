// The main menu's entry of the scenario editor, past the warning it shows while the editor is open to try
// (packages/app/editorPreview.ts; editor-preview.spec.ts tests the warning itself).
import { expect, type Locator, type Page } from '@playwright/test';
import { EDITOR_PREVIEW } from '../../editorPreview.ts';

/** Presses the menu's entry of the editor (Mansions' 'Editar Escenario', Descent's 'Editar Aventura') and goes in. */
export async function pressEditor(page: Page, entry = 'Editar Escenario'): Promise<void> {
  await page.getByRole('button', { name: entry }).click();
  if (EDITOR_PREVIEW) await page.getByRole('alertdialog').getByRole('button', { name: 'Entendido, entrar' }).click();
}

/** Leaves the workbench for the list of scenarios, from its File menu. */
export async function leaveWorkbench(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Archivo', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Volver a la lista' }).click();
}

/** Picks from one of the editor's lists (editor/Pick.tsx) by the value it writes, or the first choice. */
export async function pickFrom(list: Locator, value?: string): Promise<void> {
  await list.click();
  const choices = list.page().locator('.editor-pick-list [role="option"]');
  await (value === undefined ? choices.first() : list.page().locator(`.editor-pick-list [data-value="${value}"]`)).click();
  await expect(list.page().locator('.editor-pick-list')).toHaveCount(0);
}
