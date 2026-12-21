# Earlybird: prove-it missions

An app that won't let you off until you prove you did the thing.
Four kinds of missions, each with its own proof, and points you spend on rewards.

It runs in two modes:
- **Demo** (the web preview, or Demo mode switched on in Progress): everything is simulated with mock data.
- **Live** (on a phone in Expo Go): real GPS check-in, camera, step count and notifications. No backend yet;
  everything is saved on the phone.

## Run

```bash
npm install
npm run web      # opens in the browser inside a phone frame
npm start        # scan the QR code with Expo Go to try it on a phone (live mode)
```

## Test it for real on an iPhone (free, Expo Go)

1. **Gemini key (for the TV check).** At aistudio.google.com create a separate API key for Earlybird.
   Copy `.env.example` to `.env` and put the key after `EXPO_PUBLIC_GEMINI_API_KEY=`.
   `.env` is ignored by git: never commit it or paste the key anywhere else. Without a key, the
   Wake-up mission still works with the printed backup QR code.
2. **Start the server on the Mac and keep it awake:**
   ```bash
   git pull && npm install
   npm install --no-save @expo/ngrok@^4.1.0   # tunnel tool; re-run after a later npm install
   caffeinate -dis &          # stops the Mac sleeping
   npx expo start --tunnel ngrok   # lets the phone reach the Mac over mobile data
   ```
   Plain `--tunnel` needs an Expo account login (`npx expo login`); `--tunnel ngrok` doesn't.
   If npm fails with "Invalid URL" or a cache permission error (a work `~/.npmrc`), add a project-only
   `.npmrc` in this folder (it is git-ignored):
   ```bash
   printf "registry=https://registry.npmjs.org/\ncache=$HOME/.npm-earlybird\n" > .npmrc
   ```
3. **On the iPhone** install Expo Go, scan the QR code with the camera, and allow location, camera,
   motion and notifications when asked.
4. **Set up the missions** (Progress → the K button, or tap a mission on Today):
   - Wake-up: take a photo of your TV from where you'll stand, pick the alarm time, and print the backup QR code.
   - Arrive: at the office tap "Use my current location" (or type the address), pick the deadline and zone.
   - Move: nothing to set up; it reads your steps since midnight.

What to expect in Expo Go:
- Location and steps only update while Earlybird is open on screen. Open the app when you reach the office
  and it checks you in within a few seconds (inside the zone, GPS accurate to 50 m, two readings in a row).
- The wake alarm rings for real (looping alarm sound, even on silent, plus vibration and haptics) whenever
  Earlybird is open: at the alarm time it jumps to the ringing screen from any page and keeps ringing until the
  TV is scanned. In other apps or on the lock screen, Expo Go can only send notifications, so it sends one
  every 20 seconds for 10 minutes; tapping one opens Earlybird, which then rings. Ringing over other apps like
  the Clock alarm needs Apple's AlarmKit in an installed build (not possible in Expo Go).
- Alarm and arrival times use the iOS time wheel (tap the time).
- If iOS closes Expo Go, reopening it reloads the app from the Mac, so the Mac must stay on at home.
- The TV photo is checked by Gemini (needs internet). Photos are sent to Google for that check only.

## Working from Claude on mobile (cloud sessions)

Open Claude → Code → pick the `LowKi-07/earlybird` repo and describe the change. Dependencies install
automatically when a cloud session starts (`.claude/settings.json`). After a visible change the
session rebuilds with `npm run preview:build` and updates the phone preview at
https://claude.ai/artifact/K8Do9JB2sLpH8WqTFN5w2z (details in `CLAUDE.md`).

## Flows

Start on **Today** (4 missions; Wake is already proved). Tap a mission to open it.

- **Wake up** (+20): ringing alarm → *I'm up* → steps count down to your TV → scan → TV recognised →
  tap the coupon → *Alarm off.* Setup: New mission → Wake up → *Record my route*.
- **Arrive** (+30): live map on the way to Work → *▶ Simulate arrival* → *Checked in.*
  *▶ Skip to 9:30* shows the deadline alarm. Setup: New mission → Arrive (pick the check-in radius).
- **Move** (+40): step ring → *Start a walk* counts up to 10,000 → *Goal reached.*
  *▶ Skip to 8:00 PM* shows the evening nudge.
- **Do** (+50): 6:00 PM deadline → *Prove it* → photo, checklist or focus timer → *Proved.*

Each proof adds a 20% streak bonus; the last mission of the day adds +25 for a perfect day.
The points pill opens **Rewards** (redeem with your balance); the **K** avatar opens **Progress**,
which has **Reset demo** at the bottom.

## Structure

```
App.tsx                  tiny stack navigator + web phone frame
src/theme.ts             colour tokens and type scale
src/data/mock.ts         missions, points, rewards
src/state/AppState.tsx   local mock state + navigation
src/components/          Screen, Button, Icon, UI (cards, rings, alarm clock), Illustrations
src/screens/             HomeScreens (Today, New mission, Progress, Rewards), WakeScreens,
                         ArriveScreens, MoveDoScreens
```
