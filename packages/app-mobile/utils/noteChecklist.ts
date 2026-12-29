import { Mutex } from 'async-mutex';
import Note from '@joplin/lib/models/Note';
import { MarkupLanguage } from '@joplin/renderer';
import { _ } from '@joplin/lib/locale';

export interface ChecklistItem {
	// Index of the line in the note body
	line: number;
	checked: boolean;
	// Markdown source of the item, without its marker
	source: string;
}

const itemRegex = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s+)(.*)$/;
const fenceRegex = /^\s*(```|~~~)/;

// Finds the checklist items of a Markdown note, and returns the body without them.
export const parseChecklist = (body: string) => {
	const items: ChecklistItem[] = [];
	const otherLines: string[] = [];
	let fence = '';

	for (const [line, text] of (body ?? '').split('\n').entries()) {
		const fenceMatch = text.match(fenceRegex);
		if (fenceMatch && (!fence || fence === fenceMatch[1])) fence = fence ? '' : fenceMatch[1];

		const match = fence ? null : text.replace(/\r$/, '').match(itemRegex);
		if (match) {
			items.push({ line, checked: match[2] !== ' ', source: match[4] });
		} else {
			otherLines.push(text);
		}
	}

	return { items, otherText: otherLines.join('\n') };
};

// Returns the body with the item set to the given state, or null if the item is no longer there.
export const setItemChecked = (body: string, item: ChecklistItem, checked: boolean): string|null => {
	// The note may have changed since the card was rendered, for example because of sync, so
	// don't rely on the line number alone.
	const candidates = parseChecklist(body).items.filter(i => i.source === item.source);
	const target = candidates.find(i => i.line === item.line) ?? (candidates.length === 1 ? candidates[0] : null);
	if (!target) return null;

	const lines = body.split('\n');
	lines[target.line] = lines[target.line].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX]/, `$1${checked ? 'x' : ' '}`);
	return lines.join('\n');
};

const saveItem = async (noteId: string, item: ChecklistItem, checked: boolean) => {
	const note = await Note.load(noteId);
	if (!note || note.encryption_applied || note.is_locked || note.markup_language === MarkupLanguage.Html) {
		throw new Error(_('This note cannot be changed from its card.'));
	}

	const newBody = setItemChecked(note.body, item, checked);
	if (newBody === null) throw new Error(_('The list has changed. Please try again.'));
	if (newBody === note.body) return;

	// user_updated_time is left as it is, so that ticking an item doesn't move the card when notes
	// are sorted by date. updated_time has to change for the note to be synced.
	await Note.save({ id: note.id, parent_id: note.parent_id, body: newBody, updated_time: Date.now() }, { autoTimestamp: false });
};

const saveMutex = new Mutex();

// Changes are applied one at a time, so that ticking several items quickly doesn't lose any of them.
export const saveItemChecked = async (noteId: string, item: ChecklistItem, checked: boolean) => {
	const release = await saveMutex.acquire();
	try {
		await saveItem(noteId, item, checked);
	} finally {
		release();
	}
};
