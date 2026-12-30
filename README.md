# YouTube Tab Reader

Reads the guitar tab shown in a video and saves it as a Guitar Pro (.gp) file. It runs in your browser on Mac or Windows. The video stays on your computer.

**Early version.** Expect to fix some notes in Guitar Pro afterward.

## What it reads
- Fret numbers, chords and muted notes (X), six strings
- Note lengths from stems, beams, flags and dots, plus triplets and other tuplets
- Bar lines
- Tabs that scroll sideways or jump a screen at a time

## What it doesn't do yet
- Bends, slides, hammer-ons, pull-offs, vibrato and rests
- Tempo, time signature, tuning and repeats (you type in the tempo and beats per bar)
- Tabs that show only numbers, with no stems
- Light-on-dark tabs, and basses or 7-string guitars
- Downloading videos: it opens a video file you already have

## Try it from the code
In this folder, run `python3 -m http.server -d web 8000`, then open http://localhost:8000.

## Credits
[alphaTab](https://github.com/CoderLine/alphaTab) (MPL-2.0) draws the tab and writes the .gp file.
