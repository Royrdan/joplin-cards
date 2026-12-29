import { setupDatabaseAndSynchronizer, switchClient } from '@joplin/lib/testing/test-utils';
import Folder from '@joplin/lib/models/Folder';
import Note from '@joplin/lib/models/Note';
import { parseChecklist, saveItemChecked, setItemChecked } from './noteChecklist';

describe('noteChecklist', () => {
	beforeEach(async () => {
		await setupDatabaseAndSynchronizer(0);
		await switchClient(0);
	});

	test('should find checklist items, except in code blocks', () => {
		const { items, otherText } = parseChecklist('Intro\n- [ ] One\n  * [x] Two\n```\n- [ ] Code\n```\n- Not a checkbox');
		expect(items).toEqual([
			{ line: 1, checked: false, source: 'One' },
			{ line: 2, checked: true, source: 'Two' },
		]);
		expect(otherText).toBe('Intro\n```\n- [ ] Code\n```\n- Not a checkbox');
	});

	test('should only change the given item', () => {
		const body = 'A\r\n- [ ] Milk\r\n- [ ] Milk\r\n- [X] Eggs\r\n';
		const { items } = parseChecklist(body);
		expect(setItemChecked(body, items[1], true)).toBe('A\r\n- [ ] Milk\r\n- [x] Milk\r\n- [X] Eggs\r\n');
		expect(setItemChecked(body, items[2], false)).toBe('A\r\n- [ ] Milk\r\n- [ ] Milk\r\n- [ ] Eggs\r\n');
	});

	test('should follow an item that has moved, but not guess when it is gone or ambiguous', () => {
		const item = { line: 0, checked: false, source: 'Milk' };
		expect(setItemChecked('New\n- [ ] Milk', item, true)).toBe('New\n- [x] Milk');
		expect(setItemChecked('- [ ] Bread', item, true)).toBe(null);
		expect(setItemChecked('New\n- [ ] Milk\n- [ ] Milk', item, true)).toBe(null);
	});

	test('should save quick changes in order, without changing the date shown to the user', async () => {
		const folder = await Folder.save({ title: 'F' });
		const note = await Note.save({ parent_id: folder.id, title: 'List', body: '- [ ] A\n- [ ] B\n- [ ] C' });
		const before = await Note.load(note.id);
		const { items } = parseChecklist(before.body);
		await Promise.all([saveItemChecked(note.id, items[0], true), saveItemChecked(note.id, items[2], true), saveItemChecked(note.id, items[1], true), saveItemChecked(note.id, items[1], false)]);

		const after = await Note.load(note.id);
		expect(after.body).toBe('- [x] A\n- [ ] B\n- [x] C');
		expect(after.user_updated_time).toBe(before.user_updated_time);
		expect(after.updated_time).toBeGreaterThanOrEqual(before.updated_time);
		expect(after.title).toBe('List');
	});
});
