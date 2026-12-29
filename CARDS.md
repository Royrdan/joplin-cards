# Joplin Cards

An unofficial fork of the [Joplin](https://github.com/laurent22/joplin) Android app that shows notes as cards instead of a plain list. It isn't affiliated with or supported by the Joplin project, so please don't report its bugs there.

## What's different

- **Cards everywhere:** notebooks, tags, "All notes" and search results. The plain note list is gone.
- **Previews:** the first lines of the note, checklists with their state, and the first picture.
- **Checklists:** items can be ticked on the card. What's left to do comes first.
- **Colours:** long-press notes, then ⋮ > Card colour, or use the menu inside a note. Colours sync with the note, but only this app shows them.
- **Pinned notes:** shown first, in their own section. Long-press notes and tap the pin, or use the menu inside a note. Pins are an ordinary `pinned` tag, so they sync and also work from the official apps.
- **Sub-notebooks:** shown as cards at the top of their parent notebook.
- **Notebooks without previews:** notes in the notebooks listed in Configuration > Appearance only show their title. The default is `Logins and Keys`. This only affects the cards; it isn't encryption.

- **Updates:** the app looks for new [releases](https://github.com/Royrdan/joplin-cards/releases) on GitHub and offers the download. This can be turned off in Configuration.

Sync, encryption and the editor are unchanged. The app ID is `net.cozic.joplin.cards`, so it installs next to the official app.

## Branches

- `cards`: this fork, based on a Joplin Android release tag (currently `android-v3.8.4`).
- `dev`: the upstream development branch.

To move to a newer release, merge its `android-v*` tag into `cards`.

## Releasing

Update `cardsVersion` in `packages/app-mobile/utils/cardsUpdate.ts`, build and sign the APK with the same key as before, then publish it in a release tagged `cards-v<version>`.

## Building

You need Node, Yarn 4, JDK 17 and the Android SDK. Pass your own signing key; never commit it.

```sh
yarn install
cd packages/app-mobile && yarn build && cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a \
  -PJOPLIN_RELEASE_STORE_FILE=/path/to/key.jks -PJOPLIN_RELEASE_STORE_PASSWORD=... \
  -PJOPLIN_RELEASE_KEY_ALIAS=... -PJOPLIN_RELEASE_KEY_PASSWORD=...
```

Tests: `cd packages/app-mobile && yarn jest components/NoteGrid.test.tsx components/screens/SearchScreen utils/getNotePreviewText.test.ts`

## Credits

Joplin is by Laurent Cozic and contributors. The original card grid is by [huntervcx](https://github.com/huntervcx), from [pull request 17133](https://github.com/laurent22/joplin/pull/17133). The licence is the same as upstream; see [LICENSE](LICENSE).
