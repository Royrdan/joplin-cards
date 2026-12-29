import Tag from '@joplin/lib/models/Tag';

// Pinned notes are stored as an ordinary Joplin tag, so that pins sync between devices and can
// be seen and changed from the official apps too.
export const pinnedTagTitle = 'pinned';

export const getPinnedNoteIds = async (): Promise<string[]> => {
	const tag = await Tag.loadByTitle(pinnedTagTitle);
	return tag ? await Tag.noteIds(tag.id) : [];
};

export const setNotesPinned = async (noteIds: string[], pinned: boolean) => {
	for (const noteId of noteIds) {
		if (pinned) {
			await Tag.addNoteTagByTitle(noteId, pinnedTagTitle);
		} else {
			const tag = await Tag.loadByTitle(pinnedTagTitle);
			if (tag) await Tag.removeNote(tag.id, noteId);
		}
	}
};

// Pins all the notes, or unpins them if they are all pinned already.
export const toggleNotesPinned = async (noteIds: string[]) => {
	const pinnedIds = new Set(await getPinnedNoteIds());
	await setNotesPinned(noteIds, !noteIds.every(id => pinnedIds.has(id)));
};
