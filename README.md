# SwingLab ⚾

An iPhone web app that works as an AI hitting coach. It runs on the phone with no subscription and no server.

- **Pose tracking on the phone** (MediaPipe): skeleton overlay, head-drift lines, a 4-frame strip (Load, Foot Strike, Contact, Extension)
- **Two camera angles:** open-side (facing the hitter's chest) and catcher view
- **Cage Splitter:** splits a 20–30 second cage clip into separate swing cards
- **Bat & Diamond Kinetics log** with target badges
- **Gemini coach breakdown** using your own API key: score, #1 fix, #1 backyard drill, 4 checkpoints
- **Progress charts** filtered by bat
- Everything is stored on the phone (IndexedDB), with JSON export/import for backups

## Install on iPhone

1. Open **https://rfgeninv.github.io/swinglab/** in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Open SwingLab from the home screen, tap **Settings**, and paste your Gemini API key (get one at aistudio.google.com). The default coach is Gemini 4 Neon with High thinking (needs a key with billing on); Gemini 4 Hydrogen High works with a free key.

Open the app once on Wi-Fi so it can download the pose model (about 10 MB). After that it's cached.

## Updating

Every push to `main` rebuilds the site automatically (GitHub Actions → Pages).

## Develop

```
npm install
npm run dev
```
