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
- reader.js above() reads what is over the staff: a second network (marks.bin) names H, P, sl and bend amounts, then it follows the bend arrows to their notes. Words go to Tesseract in app.js.
- reader.js signatures() finds two stacked numbers mid-staff with no stem; a third network (times.bin) reads each half. A signature counts until the next one; with none shown, the typed beats per bar is used.
- Known gap: stem and beam positions are fixed distances under string 6, fitted to one video's style. Shorter stems aren't found.
- 6 or 8 (also 16 or 18): the network confuses them in small pictures, so sixOrEight() measures whether the left side pinches in. Two retrainings did worse; don't retry that.
- rests() uses rests.bin. joins() finds slurs and slide strokes; slurs mean hammer-on or pull-off only in videos that don't write H and P.
- Pages are joined by matching notes. Repeated licks look alike, so place() is strict and compares pictures of the bar numbers (alike()); only "different" is reliable on blurry video.
- strokes() finds tremolo marks, paren() finds (7), letterT() finds taps. Whammy amounts have a minus sign and are skipped.
- Tuplets come only from the brackets under the notes; the number is worked out from the notes inside.
- Each page is read three times. A bar line or empty stem must show in most reads, because the moving playback line can look like one.
- assemble.js lines frames up by the notes they share, lets frames vote on each number, and writes alphaTex. alphaTab turns that into .gp.
- train/ makes the network from drawn examples only (synth.py, marks.py, times.py, rests.py, train.py; needs numpy, opencv-python-headless, pillow, jax, optax). Real screenshots are for testing, never training.

- Keep alphaTab's "alphaTab.net" label visible in the drawn tab and PDF; its license header requires it.

## Tests (need Node, ffmpeg, Playwright, and the user's pictures in private/)
- node test/shots.mjs: score against private/answers.json
- node test/join.mjs: join the screenshots, write and re-read a .gp
- node test/page.cjs VIDEO OUT.gp SHOT.png: run the real page
- node test/extension.cjs VIDEO OUT.gp SHOT.png: run the extension on a stand-in youtube.com page
- node test/frames.mjs FOLDER: read a folder of frames without a browser
- node test/save.cjs VIDEO: save, overwrite and rename with real files
- node test/switch.cjs VIDEO: the on/off switch in the toolbar menu
- node test/file.cjs VIDEO OUT.gp SHOT.png: a downloaded video, from the toolbar menu to a saved .gp
- node test/times.cjs FOLDER, then node test/frames.mjs FOLDER: a drawn tab with 19 time signatures
- node test/duo.cjs FOLDER 37, then node test/duo-read.mjs FOLDER: a drawn tab for two guitars, scored
- node test/film.mjs VIDEO START SECONDS: part of a video through the real worker, no browser (no words or bar numbers)
- node test/long.cjs VIDEO OUT.gp SHOT.png: a whole long video through the extension's page (extension.cjs can't take big files)
- node test/tempo.mjs VIDEO SECONDS [START]: tempo from the playback line only
- node test/dump.mjs FILE.gp: print a .gp as text

## Layouts, guitars and tempo
- worker.js finds the staffs again whenever the known ones are gone, so a video can switch between one tab and two. Each stretch is a Score (assemble.js); finish() joins them by the printed bar numbers, else by equal notes. A stretch that fits neither is left out: endings often show other songs.
- Staffs are separate guitars only when their bar lines stand over each other.
- pages.js: several workers read pages at once; worker.js joins them in order.
- Tempo: typed, else printed, else tempos() from the playback line.
- alphaTex: put \tuning arguments in parentheses, or a rest right after is taken as one of them.
