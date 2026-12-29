import * as React from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { connect } from 'react-redux';
import { Text, StyleSheet, View, ViewStyle, AccessibilityInfo, Pressable, Image } from 'react-native';
import Note from '@joplin/lib/models/Note';
import { themeStyle } from './global-style';
import { _ } from '@joplin/lib/locale';
import shim from '@joplin/lib/shim';
import { AppState } from '../utils/types';
import { Dispatch } from 'redux';
import { NoteEntity } from '@joplin/lib/services/database/types';
import useOnLongPressProps from '../utils/hooks/useOnLongPressProps';
import isNoteLockEnabled from '@joplin/lib/services/noteLock/isNoteLockEnabled';
import Icon from './Icon';
import isSyncDisabledConflict from '@joplin/lib/services/noteList/isSyncDisabledConflict';
import Folder from '@joplin/lib/models/Folder';
import Resource from '@joplin/lib/models/Resource';
import { MarkupLanguage } from '@joplin/renderer';
import { ThemeAppearance } from '@joplin/lib/themes/type';
import { ChecklistItem, parseChecklist, saveItemChecked } from '../utils/noteChecklist';
import { cardBackground, colorFromUserData } from '../utils/noteColors';
import getNotePreviewText from '../utils/getNotePreviewText';
import { clearNoteOpenTransition, requestNoteOpenTransition } from '../utils/noteOpenTransition';

interface Props {
	dispatch: Dispatch;
	themeId: number;
	note: NoteEntity;
	width: number;
	pinned: boolean;
	// Comma-separated titles of the notebooks whose notes shouldn't have a preview
	hidePreviewNotebooks: string;
	noteSelectionEnabled: boolean;
	selectedNoteIds: string[];
}

interface CardContent {
	noteId: string;
	preview: string;
	imageUri: string;
	items: ChecklistItem[];
	color: string;
}

const emptyContent: CardContent = { noteId: '', preview: '', imageUri: '', items: [], color: '' };

const previewLineCount = 7;
const maxChecklistItems = 8;
const thumbnailHeight = 110;

// Local path of the first image of the note that is downloaded and decrypted, if any.
const firstImageUri = async (body: string) => {
	if (!body) return '';
	const ids = Array.from(body.matchAll(/(?:!\[[^\]]*\]\(|<img[^>]+src=["']):\/([0-9a-fA-F]{32})/g)).map(m => m[1]);
	for (const id of ids.slice(0, 3)) {
		const resource = await Resource.load(id);
		if (!resource || !Resource.isSupportedImageMimeType(resource.mime) || resource.mime === 'image/svg+xml') continue;
		if (!await Resource.isReady(resource)) continue;
		return `file://${Resource.fullPath(resource)}`;
	}
	return '';
};

const isPreviewHidden = (folderTitle: string, hidePreviewNotebooks: string) => {
	const titles = (hidePreviewNotebooks ?? '').split(',').map(t => t.trim().toLowerCase()).filter(t => !!t);
	return titles.includes((folderTitle ?? '').trim().toLowerCase());
};

const useStyles = (themeId: number, width: number) => {
	return useMemo(() => {
		const theme = themeStyle(themeId);

		const card: ViewStyle = {
			width,
			minHeight: 110,
			maxHeight: 380,
			borderWidth: 1,
			borderColor: theme.dividerColor,
			borderRadius: 8,
			backgroundColor: theme.backgroundColor,
			padding: 10,
			overflow: 'hidden',
		};

		return StyleSheet.create({
			card,
			cardSelected: {
				...card,
				backgroundColor: theme.selectedColor,
				borderColor: theme.color,
			},
			titleRow: {
				flexDirection: 'row',
				alignItems: 'center',
			},
			pinIcon: {
				color: theme.colorFaded,
				fontSize: theme.fontSizeSmaller,
				marginLeft: 6,
			},
			title: {
				flex: 1,
				color: theme.color,
				fontSize: theme.fontSize,
				fontWeight: 'bold',
			},
			icon: {
				color: theme.colorFaded,
				fontSize: theme.fontSize,
				marginRight: 6,
			},
			preview: {
				marginTop: 6,
				color: theme.colorFaded,
				fontSize: theme.fontSizeSmaller,
			},
			checklist: { marginTop: 4 },
			checklistItem: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
			checkbox: { paddingRight: 8, paddingVertical: 5 },
			checkboxIcon: { color: theme.color, fontSize: theme.fontSize * 1.15 },
			itemText: { flex: 1, color: theme.color, fontSize: theme.fontSizeSmaller },
			itemTextChecked: { flex: 1, color: theme.colorFaded, fontSize: theme.fontSizeSmaller, textDecorationLine: 'line-through' },
			thumbnail: {
				width: width - 2,
				height: thumbnailHeight,
				marginTop: -10,
				marginLeft: -10,
				marginBottom: 8,
				backgroundColor: theme.dividerColor,
			},
			completed: {
				opacity: 0.4,
			},
		});
	}, [themeId, width]);
};

const NoteGridCardComponent: React.FC<Props> = memo(props => {
	const styles = useStyles(props.themeId, props.width);
	const suppressPressUntilRef = useRef(0);
	const cardRef = useRef<View>(null);
	const [content, setContent] = useState<CardContent>(emptyContent);
	const [reloadCounter, setReloadCounter] = useState(0);

	const note = props.note ?? {};
	const noteId = note.id;
	const isEncrypted = !!note.encryption_applied;
	// The body of a locked note should not be exposed in the list.
	const isLocked = !!note.is_locked;

	// The note list only loads note metadata, so the body is loaded lazily, only for the cards
	// that are actually rendered (the grid is virtualized).
	useEffect(() => {
		let cancelled = false;
		if (!noteId || isEncrypted || isLocked) return () => {};
		void (async () => {
			const withBody = await Note.load(noteId, { fields: ['body', 'parent_id', 'user_data', 'markup_language'] });
			if (cancelled || !withBody) return;
			const newContent: CardContent = { ...emptyContent, noteId, color: colorFromUserData(withBody.user_data) };

			const folder = await Folder.load(withBody.parent_id);
			if (!folder || !isPreviewHidden(folder.title, props.hidePreviewNotebooks)) {
				const isHtml = withBody.markup_language === MarkupLanguage.Html;
				const { items, otherText } = isHtml ? { items: [], otherText: withBody.body } : parseChecklist(withBody.body);
				newContent.items = items;
				newContent.preview = getNotePreviewText(otherText);
				newContent.imageUri = await firstImageUri(withBody.body);
			}
			if (cancelled) return;

			setContent(previous => {
				// Show what's left to do first. The order is then kept while the list has the same
				// items, so that they don't move under the finger when they are ticked.
				const sources = (list: ChecklistItem[]) => list.map(i => `${i.line} ${i.source}`).sort().join('\n');
				if (previous.noteId === noteId && sources(previous.items) === sources(newContent.items)) {
					const lines = previous.items.map(i => i.line);
					newContent.items = lines.map(line => newContent.items.find(i => i.line === line));
				} else {
					newContent.items = [...newContent.items.filter(i => !i.checked), ...newContent.items.filter(i => i.checked)];
				}
				return newContent;
			});
		})();
		return () => { cancelled = true; };
	}, [noteId, note.parent_id, note.updated_time, isEncrypted, isLocked, props.hidePreviewNotebooks, reloadCounter]);

	// The previous content stays visible while it's being refreshed, but should never be shown for
	// another note, or once the note is locked.
	const { preview, imageUri, items, color } = content.noteId === noteId && !isEncrypted && !isLocked ? content : emptyContent;

	const onToggleItem = useCallback(async (item: ChecklistItem) => {
		const checked = !item.checked;
		setContent(previous => {
			if (previous.noteId !== noteId) return previous;
			return { ...previous, items: previous.items.map(i => i.line === item.line ? { ...i, checked } : i) };
		});
		try {
			await saveItemChecked(noteId, item, checked);
		} catch (error) {
			void shim.showErrorDialog(error.message);
			setReloadCounter(value => value + 1);
		}
	}, [noteId]);

	const onPress = useCallback(() => {
		if (Date.now() < suppressPressUntilRef.current) return;
		if (!props.note) return;
		if (props.note.encryption_applied) return;

		if (props.noteSelectionEnabled) {
			props.dispatch({ type: 'NOTE_SELECTION_TOGGLE', id: props.note.id });
		} else {
			const noteId = props.note.id;
			const openNote = () => {
				props.dispatch({ type: 'NAV_GO', routeName: 'Note', noteId });
			};
			// Let the note screen zoom in from this card.
			const card = cardRef.current;
			if (card) {
				card.measureInWindow((x, y, width, height) => {
					if (width > 0) {
						requestNoteOpenTransition({ x: x + width / 2, y: y + height / 2 });
					} else {
						clearNoteOpenTransition();
					}
					openNote();
				});
			} else {
				openNote();
			}
		}
	}, [props.note, props.noteSelectionEnabled, props.dispatch]);

	const onLongPress = useCallback(() => {
		const now = Date.now();
		if (now < suppressPressUntilRef.current) return;
		suppressPressUntilRef.current = now + 500;

		if (!props.note) return;

		if (!props.noteSelectionEnabled) {
			AccessibilityInfo.announceForAccessibility(_('Entering selection mode'));
		}

		props.dispatch({
			type: props.noteSelectionEnabled ? 'NOTE_SELECTION_TOGGLE' : 'NOTE_SELECTION_START',
			id: props.note.id,
		});
	}, [props.dispatch, props.note, props.noteSelectionEnabled]);

	const isTodo = !!Number(note.is_todo);
	const todoCompleted = !!Number(note.todo_completed);
	const isSelected = props.noteSelectionEnabled && props.selectedNoteIds.includes(note.id);
	const showSyncDisabledIcon = isSyncDisabledConflict(note);
	const showLockIcon = isNoteLockEnabled() && !!note.is_locked;
	const noteTitle = Note.displayTitle(note);

	const selectDeselectLabel = isSelected ? _('Deselect') : _('Select');
	const onLongPressProps = useOnLongPressProps({ onLongPress, actionDescription: selectDeselectLabel });

	const background = cardBackground(color, themeStyle(props.themeId).appearance === ThemeAppearance.Dark);
	const backgroundStyle = background && !isSelected ? { backgroundColor: background, borderColor: background } : null;

	const visibleItems = items.slice(0, imageUri ? maxChecklistItems / 2 : maxChecklistItems);
	const renderItem = (item: ChecklistItem) => {
		const label = getNotePreviewText(item.source);
		return <View key={item.line} style={styles.checklistItem}>
			<Pressable
				style={styles.checkbox}
				hitSlop={{ left: 10, right: 4 }}
				accessibilityRole='checkbox'
				accessibilityLabel={label}
				accessibilityState={{ checked: item.checked }}
				// While selecting notes, the whole card selects the note
				onPress={props.noteSelectionEnabled ? onPress : () => onToggleItem(item)}
				onLongPress={onLongPress}
			>
				<Icon name={item.checked ? 'ionicon checkbox-outline' : 'ionicon square-outline'} style={styles.checkboxIcon} accessibilityLabel={null} />
			</Pressable>
			<Text style={item.checked ? styles.itemTextChecked : styles.itemText} numberOfLines={1}>{label}</Text>
		</View>;
	};

	return (
		<Pressable
			ref={cardRef}
			style={[isSelected ? styles.cardSelected : styles.card, backgroundStyle, isTodo && todoCompleted ? styles.completed : null]}
			// Otherwise screen readers can't reach the checkboxes
			accessible={!visibleItems.length}
			accessibilityRole='button'
			accessibilityHint={props.noteSelectionEnabled ? '' : _('Opens note')}
			aria-pressed={props.noteSelectionEnabled ? isSelected : undefined}
			accessibilityState={{ selected: isSelected }}
			onPress={onPress}
			{...onLongPressProps}
		>
			{!!imageUri && <Image
				source={{ uri: imageUri }}
				style={styles.thumbnail}
				resizeMode='cover'
				// Decode a scaled-down copy: photos can be many megapixels
				resizeMethod='resize'
				accessibilityElementsHidden={true}
				importantForAccessibility='no'
			/>}
			<View style={styles.titleRow}>
				{isTodo && <Icon
					name={todoCompleted ? 'fas fa-check-square' : 'far fa-square'}
					style={styles.icon}
					accessibilityLabel={todoCompleted ? _('Completed to-do') : _('to-do: %s', noteTitle)}
				/>}
				{showSyncDisabledIcon && <Icon name='ionicon cloud-offline-outline' style={styles.icon} accessibilityLabel={_('Local only')} />}
				{showLockIcon && <Icon name='fas fa-lock' style={styles.icon} accessibilityLabel={_('Locked')} />}
				<Text style={styles.title} numberOfLines={2}>{noteTitle}</Text>
				{props.pinned && <Icon name='fas fa-thumbtack' style={styles.pinIcon} accessibilityLabel={_('Pinned')} />}
			</View>
			{!!preview && <Text style={styles.preview} numberOfLines={items.length ? 2 : (imageUri ? 3 : previewLineCount)}>{preview}</Text>}
			{!!visibleItems.length && <View style={styles.checklist}>
				{visibleItems.map(renderItem)}
				{items.length > visibleItems.length && <Text style={styles.preview}>{_('+ %d more', items.length - visibleItems.length)}</Text>}
			</View>}
		</Pressable>
	);
});

export default connect((state: AppState) => {
	return {
		themeId: state.settings.theme,
		hidePreviewNotebooks: state.settings['notes.hidePreviewNotebooks'],
		noteSelectionEnabled: state.noteSelectionEnabled,
		selectedNoteIds: state.selectedNoteIds,
	};
})(NoteGridCardComponent);
