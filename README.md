# YouTube Tab Reader

Reads the guitar tab shown in a video and saves it as a Guitar Pro (.gp) file. It can also save a PDF. It's an extension for Chrome and Edge, on Mac or Windows. Nothing is uploaded.

**Early version.** Expect to fix some notes in Guitar Pro afterward.

## What it reads
- Fret numbers, chords and muted notes (X), six strings
- Note lengths from stems, beams, flags and dots, plus triplets and other tuplets
- Bends (with releases and pre-bends), slides (between notes, into and out of a note), hammer-ons and pull-offs
- Two or more guitars shown at once (harmonies): each becomes its own track. The video can switch between one tab and two
- Whammy bar dives, with how deep they go
- The tempo: as printed in the video, or measured from the moving playback line
- Rests, palm muting, vibrato, two-hand tapping (T) and tremolo picking
- Held notes, such as a (7) after a 7, and ghost notes
- Chord names and other words, and "tune down" a half or whole step
- Section names and tempo changes written over the tab
- Bar lines and time signatures, including changes from bar to bar
- Tabs that scroll sideways or jump a screen at a time

## What it doesn't do yet
- Grace notes and harmonics
- Repeats, and tunings other than standard or down a half or whole step
- Beats per bar, when the video doesn't show a time signature (you type it in)
- The tempo, when it's neither printed nor shown by a moving line (you type it in)
- Tabs that show only numbers, or whose note stems are short
- Light-on-dark tabs, and basses or 7-string guitars

## Install it in Chrome or Edge
1. Get the code, either way:
   - **Clone it** (easiest to keep up to date): `git clone https://github.com/vagend/youtube-tab-reader.git`
   - **Or download it:** click **Code**, then **Download ZIP**, and unzip it.

   Keep the folder somewhere permanent; the browser reads the extension from there.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the **web** folder inside that folder.

To update, run `git pull` in the folder (or replace it with a new ZIP), click the reload arrow on the extension's card, then refresh the YouTube page.

## Use it
1. Open a YouTube video, let any ads finish, and set the quality to **1080p**.
2. Click **Read tab** at the bottom right, or click the extension's toolbar icon, then **Read tab from this video**.
3. Set Start and End (minutes:seconds) around the part where the tab shows. **Now** fills in the video's current time. Leave Tempo empty to have it worked out, or type it in. Then click **Read the tab**. It skips through the video by itself, and can take longer than the video takes to play.
4. Under **Save the tab**, click **Guitar Pro file (.gp)**, which goes to your Downloads folder, or **PDF**. If a file with that name is already there, you can overwrite it or type a new name.

**To turn it off,** click the extension's toolbar icon and flip the switch. The Read tab button stays hidden until you turn it back on.

## Use a video you've downloaded
Click the extension's toolbar icon, then **Open a downloaded video**. Drop the file anywhere on the page, or click to choose it. The rest works the same. A 1080p file is the most dependable source: no ads, no buffering, and the quality can't drop. MP4 usually works; if the browser can't play a file, it can't be read.

## Credits
[alphaTab](https://github.com/CoderLine/alphaTab) (MPL-2.0) draws the tab and writes the .gp file.

[Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) reads the section names and tempo. It runs on your computer, inside the extension.
