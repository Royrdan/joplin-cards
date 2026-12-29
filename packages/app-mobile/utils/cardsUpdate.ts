import shim from '@joplin/lib/shim';

// Version of this fork. It must match the tag of the GitHub release: cards-v<version>
export const cardsVersion = '1.2.0';

const repository = 'Royrdan/joplin-cards';

export interface CardsUpdate {
	version: string;
	downloadUrl: string;
}

const parseVersion = (version: string) => {
	const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
	return match ? match.slice(1).map(Number) : null;
};

export const isNewerVersion = (candidate: string, current: string) => {
	const a = parseVersion(candidate);
	const b = parseVersion(current);
	if (!a || !b) return false;
	for (let i = 0; i < 3; i++) {
		if (a[i] !== b[i]) return a[i] > b[i];
	}
	return false;
};

interface Release {
	tag_name?: string;
	assets?: { name: string; browser_download_url: string }[];
}

export const updateFromRelease = (release: Release, currentVersion: string): CardsUpdate|null => {
	const version = (release.tag_name ?? '').replace(/^cards-v/, '');
	if (!isNewerVersion(version, currentVersion)) return null;

	const urlPrefix = `https://github.com/${repository}/releases/download/`;
	const asset = (release.assets ?? []).find(a => a.name.endsWith('.apk') && a.browser_download_url.startsWith(urlPrefix));
	return asset ? { version, downloadUrl: asset.browser_download_url } : null;
};

export const checkForCardsUpdate = async (): Promise<CardsUpdate|null> => {
	const response = await shim.fetch(`https://api.github.com/repos/${repository}/releases/latest`, {});
	if (!response.ok) throw new Error(`Could not check for updates: ${response.status}`);
	return updateFromRelease(await response.json(), cardsVersion);
};
