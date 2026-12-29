import * as React from 'react';
import TestProviderStack from './testing/TestProviderStack';
import NoteGrid, { getColumnCount } from './NoteGrid';
import { AppState } from '../utils/types';
import { Store } from 'redux';
import createMockReduxStore from '../utils/testing/createMockReduxStore';
import setupGlobalStore from '../utils/testing/setupGlobalStore';
import { act, fireEvent, render, screen, waitFor } from '../utils/testing/testingLibrary';
import { setupDatabaseAndSynchronizer, switchClient } from '@joplin/lib/testing/test-utils';
import { msleep } from '@joplin/utils/time';
import { getPinnedNoteIds, setNotesPinned, toggleNotesPinned } from '../utils/notePins';
import Folder from '@joplin/lib/models/Folder';
import Note from '@joplin/lib/models/Note';

let testStore: Store<AppState>;

describe('NoteGrid', () => {
	beforeEach(async () => {
		await setupDatabaseAndSynchronizer(0);
		await switchClient(0);
		testStore = createMockReduxStore();
		setupGlobalStore(testStore);
	});

	test.each([
		[360, 2],
		[600, 3],
		[900, 5],
		[100, 2],
	])('should compute the column count for a width of %d', (width, expected) => {
		expect(getColumnCount(width)).toBe(expected);
	});

	test('should display the title and a preview of each note', async () => {
		const folder = await Folder.save({ title: 'Test folder' });
		const note1 = await Note.save({ parent_id: folder.id, title: 'First note', body: '# Heading\n\nSome **body** text' });
		const note2 = await Note.save({ parent_id: folder.id, title: 'Second note', body: 'Other content' });
		const notes = await Note.previews(folder.id);

		render(<TestProviderStack store={testStore}>
			<NoteGrid items={notes} notesSource='test'/>
		</TestProviderStack>);

		expect(await screen.findByText(note1.title)).toBeVisible();
		expect(await screen.findByText(note2.title)).toBeVisible();
		await waitFor(() => expect(screen.getByText('Heading\nSome body text')).toBeVisible());
		expect(screen.getByText('Other content')).toBeVisible();
	});

	test('should show pinned notes first, in their own section', async () => {
		const folder = await Folder.save({ title: 'Test folder' });
		const noteA = await Note.save({ parent_id: folder.id, title: 'Note A' });
		const noteB = await Note.save({ parent_id: folder.id, title: 'Note B' });
		await setNotesPinned([noteB.id], true);
		const notes = [noteA, noteB];

		const { unmount } = render(<TestProviderStack store={testStore}>
			<NoteGrid items={notes} notesSource='test'/>
		</TestProviderStack>);

		expect(await screen.findByText('Pinned')).toBeVisible();
		expect(screen.getByText('Others')).toBeVisible();
		const titles = screen.getAllByText(/^Note [AB]$/).map(e => e.props.children);
		expect(titles).toEqual(['Note B', 'Note A']);
		unmount();
	});

	test('should toggle pins', async () => {
		const folder = await Folder.save({ title: 'Test folder' });
		const a = await Note.save({ parent_id: folder.id, title: 'A' });
		const b = await Note.save({ parent_id: folder.id, title: 'B' });
		await toggleNotesPinned([a.id]);
		expect(await getPinnedNoteIds()).toEqual([a.id]);
		await toggleNotesPinned([a.id, b.id]);
		expect((await getPinnedNoteIds()).sort()).toEqual([a.id, b.id].sort());
		await toggleNotesPinned([a.id, b.id]);
		expect(await getPinnedNoteIds()).toEqual([]);
	});

	test('should show sub-notebooks, and hide the preview of the configured notebooks', async () => {
		const folder = await Folder.save({ title: 'Logins and Keys' });
		const child = await Folder.save({ title: 'Child notebook', parent_id: folder.id });
		await Note.save({ parent_id: folder.id, title: 'My login', body: 'secret body' });
		const notes = await Note.previews(folder.id);

		const { unmount } = render(<TestProviderStack store={testStore}>
			<NoteGrid items={notes} subFolders={[child]} notesSource='test'/>
		</TestProviderStack>);

		expect(await screen.findByText('Child notebook')).toBeVisible();
		expect(screen.getByText('My login')).toBeVisible();
		await act(() => msleep(300));
		expect(screen.queryByText('secret body')).toBeNull();
		unmount();
	});

	test('should tick an item from the card, and keep the order of the items', async () => {
		const folder = await Folder.save({ title: 'Test folder' });
		const note = await Note.save({ parent_id: folder.id, title: 'List', body: 'Intro\n\n- [x] Done\n- [ ] First\n- [ ] Second' });

		const { unmount } = render(<TestProviderStack store={testStore}>
			<NoteGrid items={await Note.previews(folder.id)} notesSource='test'/>
		</TestProviderStack>);

		const labels = () => screen.getAllByRole('checkbox').map(e => e.props.accessibilityLabel);
		await waitFor(() => expect(labels()).toEqual(['First', 'Second', 'Done']));
		expect(screen.getByText('Intro')).toBeVisible();

		fireEvent.press(screen.getByRole('checkbox', { name: 'First' }));
		await waitFor(async () => {
			expect((await Note.load(note.id)).body).toBe('Intro\n\n- [x] Done\n- [x] First\n- [ ] Second');
		});
		expect(labels()).toEqual(['First', 'Second', 'Done']);
		expect(screen.getByRole('checkbox', { name: 'First' })).toBeChecked();
		unmount();
	});
});
