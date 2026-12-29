import * as React from 'react';

import { Component } from 'react';

import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { Text, StyleSheet, Button, View } from 'react-native';
import { FolderEntity, NoteEntity } from '@joplin/lib/services/database/types';
import { AppState } from '../utils/types';
import getEmptyFolderMessage from '@joplin/lib/components/shared/NoteList/getEmptyFolderMessage';
import Folder from '@joplin/lib/models/Folder';

import { _ } from '@joplin/lib/locale';
import memoizeOne from '../utils/memoizeOne';
import NoteGrid from './NoteGrid';
import { themeStyle } from './global-style';

interface NoteListProps {
	themeId: number;
	dispatch: Dispatch;
	notesSource: string;
	items: NoteEntity[];
	folders: FolderEntity[];
	noteSelectionEnabled?: boolean;
	selectedFolderId: string|null;
	notesParentType: string;
}

class NoteListComponent extends Component<NoteListProps> {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- StyleSheet.NamedStyles<T> requires T to be the style record being passed; `any` matches the existing pattern in other mobile components
	private styles_: Record<string, StyleSheet.NamedStyles<any>>;

	public constructor(props: NoteListProps) {
		super(props);

		this.state = {
			items: [],
			selectedItemIds: [],
		};
		this.styles_ = {};

		this.createNotebookButton_click = this.createNotebookButton_click.bind(this);
	}

	private styles() {
		const themeId = this.props.themeId;
		const theme = themeStyle(themeId);

		if (this.styles_[themeId]) return this.styles_[themeId];
		this.styles_ = {};

		const styles = {
			noItemMessage: {
				paddingLeft: theme.marginLeft,
				paddingRight: theme.marginRight,
				paddingTop: theme.marginTop,
				paddingBottom: theme.marginBottom,
				fontSize: theme.fontSize,
				color: theme.color,
				textAlign: 'center',
			},
			noNotebookView: {

			},
		};

		this.styles_[themeId] = StyleSheet.create(styles);
		return this.styles_[themeId];
	}

	private createNotebookButton_click() {
		this.props.dispatch({
			type: 'NAV_GO',
			routeName: 'Folder',
			folderId: null,
		});
	}

	// Sub-notebooks of the current notebook. Without them, a notebook that only contains other
	// notebooks would look empty.
	private subFolders = memoizeOne((folders: FolderEntity[], notesParentType: string, selectedFolderId: string|null) => {
		if (notesParentType !== 'Folder' || !selectedFolderId) return [];
		return folders
			.filter(f => f.parent_id === selectedFolderId && !f.deleted_time)
			.sort((a, b) => Folder.displayTitle(a).localeCompare(Folder.displayTitle(b), undefined, { numeric: true }));
	});

	public render() {
		const subFolders = this.subFolders(this.props.folders, this.props.notesParentType, this.props.selectedFolderId);

		if (this.props.items.length || subFolders.length) {
			return <NoteGrid items={this.props.items} subFolders={subFolders} notesSource={this.props.notesSource} />;
		} else {
			if (!Folder.atLeastOneRealFolderExists(this.props.folders)) {
				const noItemMessage = _('You currently have no notebooks.');
				return (
					<View style={this.styles().noNotebookView}>
						<Text style={this.styles().noItemMessage}>{noItemMessage}</Text>
						<Button title={_('Create a notebook')} onPress={this.createNotebookButton_click} />
					</View>
				);
			} else {
				return <Text style={this.styles().noItemMessage}>
					{getEmptyFolderMessage(this.props.folders, this.props.selectedFolderId)}
				</Text>;
			}
		}
	}
}


const NoteList = connect((state: AppState) => {
	return {
		items: state.notes,
		folders: state.folders,
		notesSource: state.notesSource,
		themeId: state.settings.theme,
		noteSelectionEnabled: state.noteSelectionEnabled,
		selectedFolderId: state.selectedFolderId,
		notesParentType: state.notesParentType,
	};
})(NoteListComponent);

export default NoteList;
