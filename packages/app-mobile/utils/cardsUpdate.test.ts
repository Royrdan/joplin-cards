import { isNewerVersion, updateFromRelease } from './cardsUpdate';

describe('cardsUpdate', () => {
	test.each([
		['1.2.1', '1.2.0', true],
		['1.10.0', '1.9.9', true],
		['1.2.0', '1.2.0', false],
		['1.1.9', '1.2.0', false],
		['android-v9.0.0', '1.2.0', false],
	])('should compare %s with %s', (candidate, current, expected) => {
		expect(isNewerVersion(candidate, current)).toBe(expected);
	});

	test('should only offer APKs from the releases of this repository', () => {
		const good = { name: 'joplin-cards-1.3.0.apk', browser_download_url: 'https://github.com/Royrdan/joplin-cards/releases/download/cards-v1.3.0/joplin-cards-1.3.0.apk' };
		const bad = { name: 'joplin-cards-1.3.0.apk', browser_download_url: 'https://example.com/joplin-cards-1.3.0.apk' };
		expect(updateFromRelease({ tag_name: 'cards-v1.3.0', assets: [good] }, '1.2.0')).toEqual({ version: '1.3.0', downloadUrl: good.browser_download_url });
		expect(updateFromRelease({ tag_name: 'cards-v1.3.0', assets: [bad] }, '1.2.0')).toBe(null);
		expect(updateFromRelease({ tag_name: 'cards-v1.3.0', assets: [] }, '1.2.0')).toBe(null);
		expect(updateFromRelease({ tag_name: 'cards-v1.2.0', assets: [good] }, '1.2.0')).toBe(null);
	});
});
