import { setupDatabaseAndSynchronizer, switchClient } from '@joplin/lib/testing/test-utils';
import Folder from '@joplin/lib/models/Folder';
import Note from '@joplin/lib/models/Note';
import { cardBackground, colorFromUserData, setNotesColor } from './noteColors';

describe('noteColors', () => {
	beforeEach(async () => {
		await setupDatabaseAndSynchronizer(0);
		await switchClient(0);
	});

	test('should set, change and clear the colour, without changing the date shown to the user', async () => {
		const folder = await Folder.save({ title: 'F' });
		const note = await Note.save({ parent_id: folder.id, title: 'N', body: 'text' });
		const color = async () => colorFromUserData((await Note.load(note.id)).user_data);
		const date = (await Note.load(note.id)).user_updated_time;

		expect(await color()).toBe('');
		await setNotesColor([note.id], 'red');
		expect(await color()).toBe('red');
		await setNotesColor([note.id], 'blue');
		expect(await color()).toBe('blue');
		await setNotesColor([note.id], '');
		expect(await color()).toBe('');

		const after = await Note.load(note.id);
		expect(after.body).toBe('text');
		expect(after.user_updated_time).toBe(date);
	});

	test('should ignore unknown colours and invalid data', () => {
		expect(cardBackground('nope', false)).toBe(null);
		expect(cardBackground('', true)).toBe(null);
		expect(cardBackground('red', true)).not.toBe(cardBackground('red', false));
		expect(colorFromUserData('{broken')).toBe('');
	});
});
