# Earlybird — notes for Claude sessions

Expo + React Native + TypeScript app. Two modes: **demo** (web preview, mock data) and **live** (phone in
Expo Go: real GPS, camera, Pedometer, notifications, Gemini TV check; state saved on the phone with
AsyncStorage). `live = CAN_GO_LIVE && !demo` in `src/state/AppState.tsx`; device code is in `src/device/`.
No backend or auth yet. See README.md for the flows and the Expo Go test steps.

**Secrets:** the Gemini key is read from `EXPO_PUBLIC_GEMINI_API_KEY` in `.env` (git-ignored). Never commit
it, and never let it into the web preview: `preview:build` blanks it and fails if a Google key is found.
The app also has a real iPhone build (Xcode, free Apple ID; README "Install it as a real iPhone app"). It
adds native parts Expo Go lacks: the AlarmKit bridge in `modules/earlybird-alarm` and background
geofencing in `src/device/geofence.ts`. Code must keep working in Expo Go too (those modules are optional
at runtime). Merges to `main` ship JavaScript over the air via `.github/workflows/ota-update.yml`; any
native change (permissions, plugins, `modules/`) needs a new Xcode install, so raise `version` in
`app.json` with it. No remote push: a free Apple account can't sign it.

The owner often works from the Claude mobile app (cloud sessions), so they can't run a dev server or
Expo Go against this machine. **After any visible change, rebuild and republish the phone preview.**

## Phone preview (claude.ai Artifact)

Live preview: https://claude.ai/artifact/K8Do9JB2sLpH8WqTFN5w2z

1. Dependencies: a SessionStart hook runs `npm ci` in cloud sessions; run it yourself if
   `node_modules` is missing
2. `npx tsc --noEmit`
3. `npm run preview:build` — static web export into `dist/` with relative paths (`_expo/` is renamed
   to `expo/` because the artifact host reserves names starting with `_`).
4. Publish with the Artifact tool, updating the existing artifact:
   - `url`: the live preview link above (read it first if this conversation hasn't)
   - `file_path`: `dist/index.html`, `root`: `dist`
   - `files`: every file under `dist/` except `index.html` and `metadata.json`
     (`find dist -type f ! -name index.html ! -name metadata.json`). The JS bundle name changes
     every build, so include the new one and set the old bundle path to `null`.
5. Commit, push the branch, and tell the owner the preview link.

## Conventions

- Navigation is a deliberately tiny stack in `App.tsx` + `src/state/AppState.tsx` (the owner asked
  not to over-engineer). Prefer extending it over migrating to Expo Router unless asked.
- **Look:** black and white first, with colour only for data and accents. Use the tokens in
  `src/theme.ts`. Everyday screens are white with subtle grey cards (`card` fill + `cardLine`
  border); alarm and camera screens are dark with white actions (`Button variant="inverse"`).
  Category colours (Wake indigo, Arrive blue, Move orange, Do teal) and success green are for
  rings, dots, badges and points cards, never whole screens. No emoji; icons are `Icon`
  (stroke SVG in `src/components/Icon.tsx`).
- The screens follow the owner's design canvas (a separate claude.ai artifact; keep its link and
  files out of this public repo). Personal photos (home, desk, map) stay in the canvas; the app
  draws stand-ins in `src/components/Illustrations.tsx`.
- Prototype-only controls (e.g. "▶ Simulate arrival") use `SimPill` so they read as demo controls.
- Animations: pass `useNativeDriver: ND` from `src/theme.ts` (native driver isn't available on web).
- Use `useScreenWidth()` rather than `useWindowDimensions()` for layout widths (web phone frame).
