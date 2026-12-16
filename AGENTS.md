This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

This project uses pnpm: run `pnpm exec` (or `pnpm dlx` for one-off CLIs) wherever docs say `npx`.

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Checking changes and evidence

The project targets Android and web for now. This section overrides any global rule or skill that asks for iOS.

- **iOS: skip it.** Don't build for iOS, claim or boot a simulator, or capture iOS screenshots or recordings. Don't list missing iOS evidence in a PR, under Still open or in a reply.
- **Web: the default.** Check and capture every change in the web version of the app. For a branch, run it locally (`pnpm web`). Once merged, use the hosted preview, which CI deploys from `main`: https://ashmoun-delivery--preview.expo.app.
- **Backend: local.** Test against a Convex backend on this machine, set up as in the README's "Run locally", on web and on the emulator. Don't create a cloud dev deployment for a branch or test against the shared dev backend: every photo they serve counts against the plan's 1 GB of monthly downloads.
- **Android emulator: only when web can't show it.** Use it for the keyboard, safe areas, sheets, navigation, native modules (maps, location, notifications, image picker) and other platform-specific code.
- Keep shared code working on iOS: don't remove iOS code or config because it goes unchecked.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
