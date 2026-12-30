# YouTube Tab Reader: notes for Claude Code

- Its own project, completely separate from Guitar Practice Studio. Don't share code or link the two.
- Goal: a video file with tab on screen in, a .gp file that opens in Guitar Pro out.
- Main use: a browser extension that reads a video playing on YouTube, since most people can't download videos. Opening a file also works. It never downloads videos.
- Installed from GitHub (Load unpacked). The user doesn't want it listed in the Chrome store.
- Saves both .gp and PDF.
- The repository is public. Never commit videos, screenshots, or tab copied from them: they go in private/ (ignored).
- American spelling everywhere. Say what was and wasn't tested, and state assumptions.

## How it works
- web/ is the whole app: plain HTML/JS, no build step, nothing uploaded.
- app.js grabs a frame a second. worker.js finds the strings once from 12 frames together (they never move in a video), then reads each changed frame.
- web/ is also the extension. youtube.js adds the button on youtube.com, seeks the player and passes frames to index.html?panel in a frame.
- reader.js reads one frame. The number sits on top of its stem, so it looks only there. A small network (model.bin) names the number.
- assemble.js lines frames up by the notes they share, lets frames vote on each number, and writes alphaTex. alphaTab turns that into .gp.
- train/ makes the network from drawn examples only (synth.py, train.py; needs numpy, opencv-python-headless, pillow, jax, optax). Real screenshots are for testing, never training.

## Tests (need Node, ffmpeg, Playwright, and the user's pictures in private/)
- node test/shots.mjs: score against private/answers.json
- node test/join.mjs: join the screenshots, write and re-read a .gp
- node test/page.cjs VIDEO OUT.gp SHOT.png: run the real page
- node test/extension.cjs VIDEO OUT.gp SHOT.png: run the extension on a stand-in youtube.com page
- node test/dump.mjs FILE.gp: print a .gp as text
