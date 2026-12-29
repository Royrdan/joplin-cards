import * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { FlatList, LayoutChangeEvent, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { FolderEntity, NoteEntity, TagEntity } from '@joplin/lib/services/database/types';
import Folder from '@joplin/lib/models/Folder';
import { _ } from '@joplin/lib/locale';
import { AppState } from '../utils/types';
import { getPinnedNoteIds } from '../utils/notePins';
import { themeStyle } from './global-style';
import Icon from './Icon';
import NoteGridCard from './NoteGridCard';

interface Props {
	dispatch: Dispatch;
	themeId: number;
	tags: TagEntity[];
	syncStarted: boolean;
	items: NoteEntity[];
	notesSource: string;
	// Notebooks to show, as cards, before the notes
	subFolders?: FolderEntity[];
	// Whether pinned notes should be moved to their own section, at the top
	groupPinned?: boolean;
}

type Row =
	{ type: 'header'; key: string; title: string } |
	{ type: 'folders'; key: string; folders: FolderEntity[] } |
	{ type: 'notes'; key: string; notes: NoteEntity[] };

const gap = 10;
const minCardWidth = 160;
const noFolders: FolderEntity[] = [];

// Number of columns that fit in the given width (2 on most phones in portrait, more in
// landscape and on tablets).
export const getColumnCount = (availableWidth: number) => {
	return Math.max(2, Math.floor((availableWidth + gap) / (minCardWidth + gap)));
};

const chunk = <T, >(items: T[], size: number) => {
	const output: T[][] = [];
	for (let i = 0; i < items.length; i += size) output.push(items.slice(i, i + size));
	return output;
};

export const buildRows = (notes: NoteEntity[], pinnedIds: Set<string>, subFolders: FolderEntity[], columnCount: number): Row[] => {
	const noteRows = (section: string, sectionNotes: NoteEntity[]): Row[] => {
		return chunk(sectionNotes, columnCount).map(row => ({ type: 'notes', key: `${section}-${row[0].id}`, notes: row }));
	};

	const pinned = notes.filter(n => pinnedIds.has(n.id));
	const others = notes.filter(n => !pinnedIds.has(n.id));

	const output: Row[] = chunk(subFolders, columnCount).map(row => ({ type: 'folders', key: `folders-${row[0].id}`, folders: row }));
	if (pinned.length) {
		output.push({ type: 'header', key: 'header-pinned', title: _('Pinned') });
		output.push(...noteRows('pinned', pinned));
		if (others.length) output.push({ type: 'header', key: 'header-others', title: _('Others') });
	}
	output.push(...noteRows('others', others));
	return output;
};

const useStyles = (themeId: number, cardWidth: number) => {
	return useMemo(() => {
		const theme = themeStyle(themeId);
		return StyleSheet.create({
			root: { flex: 1 },
			// The bottom padding prevents the "new note" button from covering the last card
			content: { padding: gap, paddingBottom: 90 },
			row: { flexDirection: 'row', gap, marginBottom: gap },
			header: {
				color: theme.colorFaded,
				fontSize: theme.fontSizeSmaller,
				fontWeight: 'bold',
				marginTop: 4,
				marginBottom: 8,
				marginLeft: 4,
			},
			folderCard: {
				width: cardWidth,
				minHeight: 52,
				flexDirection: 'row',
				alignItems: 'center',
				padding: 10,
				borderRadius: 8,
				backgroundColor: theme.backgroundColor3,
			},
			folderIcon: { color: theme.colorFaded, fontSize: theme.fontSize, marginRight: 8 },
			folderTitle: { flexShrink: 1, color: theme.color, fontSize: theme.fontSize, fontWeight: 'bold' },
		});
	}, [themeId, cardWidth]);
};

const usePinnedIds = (enabled: boolean, items: NoteEntity[], tags: TagEntity[], syncStarted: boolean) => {
	const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());

	useEffect(() => {
		let cancelled = false;
		if (!enabled) return () => {};
		void (async () => {
			const ids = await getPinnedNoteIds();
			if (cancelled) return;
			// Keep the same object when nothing has changed, to avoid re-rendering the grid
			setPinnedIds(previous => {
				return previous.size === ids.length && ids.every(id => previous.has(id)) ? previous : new Set(ids);
			});
		})();
		return () => { cancelled = true; };
		// Tags change when a note is pinned locally, and sync may bring in pins from other devices.
	}, [enabled, items, tags, syncStarted]);

	return pinnedIds;
};

const NoteGridComponent: React.FC<Props> = props => {
	const { width: windowWidth } = useWindowDimensions();
	const listRef = useRef<FlatList<Row>>(null);
	const subFolders = props.subFolders ?? noFolders;
	const pinnedIds = usePinnedIds(props.groupPinned !== false, props.items, props.tags, props.syncStarted);

	// Use the width of the container rather than the window, since the notes
	// aren't necessarily full-width (e.g. side menu or split layouts). Until the first
	// layout pass, fall back to the window width.
	const [containerWidth, setContainerWidth] = useState(0);
	const onLayout = useCallback((event: LayoutChangeEvent) => {
		setContainerWidth(event.nativeEvent.layout.width);
	}, []);
	const width = containerWidth > 0 ? containerWidth : windowWidth;

	const availableWidth = width - gap * 2;
	const columnCount = getColumnCount(availableWidth);
	const cardWidth = Math.floor((availableWidth - gap * (columnCount - 1)) / columnCount);
	const styles = useStyles(props.themeId, cardWidth);

	const rows = useMemo(() => {
		return buildRows(props.items, pinnedIds, subFolders, columnCount);
	}, [props.items, pinnedIds, subFolders, columnCount]);

	// Reset the scroll position when switching notebook / tag.
	useEffect(() => {
		listRef.current?.scrollToOffset({ offset: 0, animated: false });
	}, [props.notesSource]);

	const dispatch = props.dispatch;
	const renderItem = useCallback(({ item: row }: { item: Row }) => {
		if (row.type === 'header') return <Text style={styles.header} role='heading'>{row.title}</Text>;

		if (row.type === 'folders') {
			return <View style={styles.row}>
				{row.folders.map(folder => {
					const icon = Folder.unserializeIcon(folder.icon);
					return <Pressable
						key={folder.id}
						style={styles.folderCard}
						accessibilityRole='button'
						accessibilityHint={_('Opens notebook')}
						onPress={() => dispatch({ type: 'NAV_GO', routeName: 'Notes', folderId: folder.id })}
					>
						{icon?.emoji ? <Text style={styles.folderIcon}>{icon.emoji}</Text> : <Icon name='far fa-folder' style={styles.folderIcon} accessibilityLabel={null} />}
						<Text style={styles.folderTitle} numberOfLines={2}>{Folder.displayTitle(folder)}</Text>
					</Pressable>;
				})}
			</View>;
		}

		return <View style={styles.row}>
			{row.notes.map(note => <NoteGridCard key={note.id} note={note} width={cardWidth} pinned={pinnedIds.has(note.id)} />)}
		</View>;
	}, [styles, cardWidth, pinnedIds, dispatch]);

	return (
		<View style={styles.root} onLayout={onLayout}>
			<FlatList
				ref={listRef}
				data={rows}
				contentContainerStyle={styles.content}
				renderItem={renderItem}
				keyExtractor={row => row.key}
			/>
		</View>
	);
};

export default connect((state: AppState) => {
	return {
		themeId: state.settings.theme,
		tags: state.tags,
		syncStarted: state.syncStarted,
	};
})(NoteGridComponent);
