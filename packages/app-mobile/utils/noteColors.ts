import { ModelType } from '@joplin/lib/BaseModel';
import { deleteItemUserData, getUserData, setItemUserData } from '@joplin/lib/models/utils/userData';
import { UserData } from '@joplin/lib/services/database/types';
import { _ } from '@joplin/lib/locale';
import { DialogControl } from '../components/DialogManager/types';

interface NoteColor {
	id: string;
	symbol: string;
	label: ()=> string;
	light: string;
	dark: string;
}

export const noteColors: NoteColor[] = [
	{ id: 'red', symbol: '🔴', label: () => _('Red'), light: '#fbd5d0', dark: '#6b2a26' },
	{ id: 'orange', symbol: '🟠', label: () => _('Orange'), light: '#fde0c2', dark: '#66401c' },
	{ id: 'yellow', symbol: '🟡', label: () => _('Yellow'), light: '#fdf3bf', dark: '#5f5112' },
	{ id: 'green', symbol: '🟢', label: () => _('Green'), light: '#d9efd3', dark: '#28502f' },
	{ id: 'blue', symbol: '🔵', label: () => _('Blue'), light: '#d3e5f7', dark: '#24476b' },
	{ id: 'purple', symbol: '🟣', label: () => _('Purple'), light: '#e6d9f3', dark: '#48306a' },
	{ id: 'brown', symbol: '🟤', label: () => _('Brown'), light: '#ecdfd2', dark: '#4e3b2c' },
	{ id: 'grey', symbol: '⚫', label: () => _('Grey'), light: '#e4e6e9', dark: '#43474d' },
];

// Colours are stored in the "user data" of the note, which Joplin syncs (and encrypts) with it.
const namespace = 'joplin-cards';
const key = 'color';

export const colorFromUserData = (serializedUserData: string|undefined): string => {
	if (!serializedUserData) return '';
	try {
		return getUserData<string>(JSON.parse(serializedUserData) as UserData, namespace, key) ?? '';
	} catch {
		return '';
	}
};

export const cardBackground = (colorId: string, isDark: boolean): string|null => {
	const color = noteColors.find(c => c.id === colorId);
	if (!color) return null;
	return isDark ? color.dark : color.light;
};

export const setNotesColor = async (noteIds: string[], colorId: string) => {
	for (const noteId of noteIds) {
		if (colorId) {
			await setItemUserData(ModelType.Note, noteId, namespace, key, colorId);
		} else {
			await deleteItemUserData(ModelType.Note, noteId, namespace, key);
		}
	}
};

export const chooseNotesColor = async (dialogs: DialogControl, noteIds: string[]) => {
	const choice = await dialogs.showMenu<string>(_('Card colour'), [
		{ text: `⚪  ${_('No colour')}`, id: 'none' },
		...noteColors.map(c => ({ text: `${c.symbol}  ${c.label()}`, id: c.id })),
	]);
	if (!choice) return;
	await setNotesColor(noteIds, choice === 'none' ? '' : choice);
};
