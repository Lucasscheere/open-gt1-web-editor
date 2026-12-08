diff --git a/README.md b/README.md
index 4b95399..ff8d34c 100644
--- a/README.md
+++ b/README.md
@@ -4,7 +4,11 @@ An unofficial, open-source editor for the **BOSS GT-1** that runs in the browser
 BOSS TONE STUDIO for GT-1 (Adobe AIR) and talks to the unit over USB with Web MIDI, using the normal
 GT-1 driver. Not affiliated with Roland / BOSS.
 
-**Open it:** <https://torugo.github.io/open-gt1-web-editor/> (Chrome, Edge or another Chromium browser)
+> This is a fork of [Torugo/open-gt1-web-editor](https://github.com/Torugo/open-gt1-web-editor) (GNU AGPL-3.0). It adds a copy/swap tool and a
+> CTL/EXP assign editor; see [What this fork adds](#what-this-fork-adds).
+
+**Open it:** <https://lucasscheere.github.io/open-gt1-web-editor/> (this fork) or the original at
+<https://torugo.github.io/open-gt1-web-editor/> (Chrome, Edge or another Chromium browser)
 
 ## Getting started
 
@@ -24,12 +28,13 @@ No GT-1 at hand? **Try the demo first** on the setup screen runs the editor agai
 - Hover hints with the real pedal or amp each effect models ([list](docs/effects.md))
 - User memories U01–U99: load, and **Write** the current sound into one
 - Factory presets, `.tsl` import and export
-- CTL/EXP assign editor
-- Copy/move between memories
+- CTL/EXP assign editor (beta, this fork): see [What this fork adds](#what-this-fork-adds)
+- Copy and swap between memories, with undo (this fork)
 - Follows changes made on the unit itself, including pedal and assign movements
 - Demo mode with a simulated GT-1 and random patches
 
-Not rebuilt yet: system settings, tuner
+Not rebuilt yet: system settings, tuner.
+
 Tested on a real GT-1 with Chrome on Windows. Firefox and Safari lack the Web MIDI support it needs.
 Also tested on Ubuntu 26.04.1 LTS (kernel 7.0.0-43) with Chrome 157.0.8103.78.
 The GT-1 is detected as a class-compliant USB MIDI device (ALSA), with no
@@ -39,6 +44,31 @@ not run. Verified: connecting to the GT-1, writing and effect chain.
 Firefox 154.0 (snap) did not work in this test: the page shows "WebMIDI
 requires a site permission add-on to activate" and the GT-1 is not connected.
 
+## What this fork adds
+
+Changes made in [Lucasscheere/open-gt1-web-editor](https://github.com/Lucasscheere/open-gt1-web-editor) on top of the original:
+
+- **Copy and swap between memories**, with undo (also proposed to the original project as a pull request).
+- **CTL/EXP assign editor (beta)**: open it with **Assigns…** in the top bar. It reads and writes the six
+  assigns of the current sound live (source, target, min/max, mode, pedal settings) and follows changes made
+  on the unit. Reading was checked on a real GT-1; editing is still being validated. The order of the
+  sources follows Roland's Parameter Guide (EXP1, CTL1, EXP2, CTL2, CTL3, internal pedal, wave pedal).
+- **Linux notes** for Ubuntu with Chrome and Firefox.
+
+### Assign target names
+
+The unit stores an assign target as a number. The names (for example "DELAY ON/OFF") are Roland's wording and
+are not part of this repository, so without them targets appear as numbers. To show names, click
+**Load names…** in the Assigns window and pick a JSON file you made yourself; it is kept only in your
+browser. Format:
+
+```json
+{ "targets": [ { "id": 0, "group": "FX1", "name": "ON/OFF" } ] }
+```
+
+`id` is the position of the target in the TARGET list of the GT-1 Parameter Guide, starting at 0. When you
+run it locally, `app/data/assign-names.json` (git-ignored) is read as well.
+
 ## Run it yourself
 
 ```
@@ -61,6 +91,7 @@ python -m http.server 8123 --bind 127.0.0.1 -d app      # serve app/; uses app/d
 | `app/` | The web app: static files, no build step, deployed to GitHub Pages as-is |
 | `app/js/devices/gt1.js` | Everything GT-1 specific (memory map, commands, blocks, hints) |
 | `app/js/extract.js` | Reads the tables out of the user's BOSS TONE STUDIO |
+| `app/js/assigns/` | The assign editor: discovery, model, adapters and UI (logic tests: `node tools/test_assigns.mjs`) |
 | `tools/` | The same extraction in Python, plus `make_effects_doc.py` |
 | `docs/` | [Protocol and commands](docs/protocol.md), [effects](docs/effects.md), [other devices](docs/devices.md) |