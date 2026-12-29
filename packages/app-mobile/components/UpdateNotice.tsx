import * as React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { connect } from 'react-redux';
import { AppState as RNAppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Logger from '@joplin/utils/Logger';
import { Hour } from '@joplin/utils/time';
import Setting from '@joplin/lib/models/Setting';
import { _ } from '@joplin/lib/locale';
import { AppState } from '../utils/types';
import { CardsUpdate, checkForCardsUpdate } from '../utils/cardsUpdate';
import { themeStyle } from './global-style';

const logger = Logger.create('UpdateNotice');

interface Props {
	themeId: number;
	enabled: boolean;
	dismissedVersion: string;
}

const checkInterval = 6 * Hour;
let lastCheckTime = 0;
let lastResult: CardsUpdate|null = null;

const useStyles = (themeId: number) => {
	return useMemo(() => {
		const theme = themeStyle(themeId);
		return StyleSheet.create({
			root: {
				flexDirection: 'row',
				alignItems: 'center',
				paddingLeft: 14,
				backgroundColor: theme.backgroundColor3,
			},
			message: { flex: 1, color: theme.color, fontSize: theme.fontSizeSmaller },
			button: { paddingHorizontal: 12, paddingVertical: 14 },
			buttonText: { color: theme.color, fontSize: theme.fontSizeSmaller, fontWeight: 'bold' },
		});
	}, [themeId]);
};

// This fork isn't on the Play Store, so it has to look for new versions itself.
const UpdateNotice: React.FC<Props> = props => {
	const styles = useStyles(props.themeId);
	const [update, setUpdate] = useState<CardsUpdate|null>(lastResult);
	const enabled = props.enabled && Platform.OS === 'android';

	useEffect(() => {
		if (!enabled) return () => {};
		let cancelled = false;

		const check = async () => {
			if (Date.now() - lastCheckTime < checkInterval) return;
			lastCheckTime = Date.now();
			try {
				lastResult = await checkForCardsUpdate();
				if (!cancelled) setUpdate(lastResult);
			} catch (error) {
				// Most likely offline
				logger.info('Update check failed:', error.message);
			}
		};

		void check();
		const subscription = RNAppState.addEventListener('change', state => {
			if (state === 'active') void check();
		});
		return () => {
			cancelled = true;
			subscription.remove();
		};
	}, [enabled]);

	const onDownload = useCallback(() => {
		if (update) void Linking.openURL(update.downloadUrl);
	}, [update]);

	const onDismiss = useCallback(() => {
		if (update) Setting.setValue('cards.dismissedUpdate', update.version);
	}, [update]);

	if (!enabled || !update || update.version === props.dismissedVersion) return null;

	return <View style={styles.root}>
		<Text style={styles.message}>{_('Joplin Cards %s is available', update.version)}</Text>
		<Pressable style={styles.button} accessibilityRole='button' onPress={onDismiss}>
			<Text style={styles.buttonText}>{_('Skip')}</Text>
		</Pressable>
		<Pressable style={styles.button} accessibilityRole='button' onPress={onDownload}>
			<Text style={styles.buttonText}>{_('Download')}</Text>
		</Pressable>
	</View>;
};

export default connect((state: AppState) => {
	return {
		themeId: state.settings.theme,
		enabled: state.settings['cards.checkForUpdates'],
		dismissedVersion: state.settings['cards.dismissedUpdate'],
	};
})(UpdateNotice);
