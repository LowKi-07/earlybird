# Earlybird: prove-it missions

A clickable UX prototype for an app that won't let you off until you prove you did the thing.
Four kinds of missions, each with its own proof, and points you spend on rewards.
Everything is simulated with local mock data: no camera, GPS, maps API, step counter, real alarms or backend.

## Run

```bash
npm install
npm run web      # opens in the browser inside a phone frame
npm start        # scan the QR code with Expo Go to try it on a phone
```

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
