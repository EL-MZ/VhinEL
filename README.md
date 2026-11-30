# VHINEL

**A vinyl record archive and interactive turntable for foobar2000.**

VHINEL is a fork of [RhinE](https://github.com/ericzhang12111-cell/RhinE) with a browsable vinyl archive and an interactive listening room. Flip through the crates, pull an LP from its jacket, set it on the platter, and lower the needle to start playback in foobar2000.

![Immersion demo showing rack browsing, sleeve inspection, vinyl cueing, turntable controls, the playback queue, and material changes](screenshots/vhinel-immersion.webp)

[Explore Immersion](#immersion) · [Install VHINEL](#install-vhinel) · [Controls and settings](GUIDE.md) · [Blender assets and build notes](authoring/vinyl/INTEGRATION.md)

## What's new in VHINEL

| Feature | What changed |
| --- | --- |
| **Vinyl Archive** | Use the wheel or `↑` and `↓` to flip through records in Array. Each jacket pivots from its bottom edge onto the pile in front. Reverse direction to return it. Click an exposed sleeve or spine to select it. The previous crate stays visible and clickable on the right. The Room view also uses vinyl jackets, and Cover Grid is available for browsing by artwork. |
| **Sleeve backs** | Array gives each jacket visible thickness and its own edge colors. Generated backs use colors from the front cover and show up to 12 tracks in a small, centered list. |
| **Interactive turntable** | Open an LP in Array or Room. Drag the jacket sideways or click it to see the back. With the front facing you, pull the record out by its rim and drop it onto the platter. The disc settles silently. Click the tonearm or Play to lower the needle and start playback. A partial pull or missed drop returns the record to the sleeve. |
| **Immersion listening room** | Browse the Array crates behind the deck, inspect and cue a record, then use the deck controls or queue drawer. Switch between Front and Inclined views and choose independent floor, rack, and wall finishes. |
| **Playback animation** | Album artwork becomes the rotating center label, with a VHINEL label as fallback. The disc makes one turn in about 3.6 seconds and holds its position when paused. The tonearm follows album progress when album duration is available, or track progress otherwise. |
| **Editable playback queue** | Starting an album from Archive fills an empty queue with its remaining tracks. Switching albums replaces the automatically queued tracks. Open `QUEUE` in the player bar to reorder or remove tracks, or click **Empty Queue** to clear all upcoming tracks. |
| **Add to queue** | In Archive, drag a cover or track row to the right and release when `ADD TO QUEUE` appears. In Playlists, select tracks and click or swipe right on the header's `ADD TO QUEUE` button, or drop the selection onto the right-hand panel. |
| **Copy tracks between playlists** | Use `Add to playlist` beside `LAYOUT`, drag selected tracks onto a destination playlist, or right-click the destination and choose `Add selected tracks here`. Tracks already in the destination are skipped. |

The fork also includes the editable Blender scene, rendered jackets and turntable layers, export and verification scripts, and an [interaction preview](authoring/vinyl/proofs/interaction.mp4).

## Play a record

### 1. Browse and select an LP

Open **Archive → Array** and flip through the crate with the mouse wheel or the up and down arrows. Select a jacket, then click it again or press `Enter` to inspect it. You can also inspect a jacket from **Room**.

### 2. Pull the record by its rim

Grab the exposed rim and drag the record out of the sleeve.

![Record rim peeking out of the album sleeve beside the empty turntable](screenshots/1.png)

### 3. Drop the record onto the platter

Drag the record over the platter and release it.

![Record pulled clear of the sleeve, with the prompt to drop it onto the platter](screenshots/2.png)

### 4. Listen as the stylus lands

Dropping the record opens **Now Spinning** with the needle raised. Click the tonearm or **Play** to start. Lift the needle to pause, then drop it to resume from the same position.

![Record seated on the platter with the tonearm lowered and the sleeve alongside](screenshots/3.png)

## Immersion

Open **Immersion** from the header or **Now Spinning** from the transport. Both open the same listening room.

| Control | What you can do |
| --- | --- |
| **Record Racks** | Click a rear crate or the button to move into the shelves. Use the wheel or `↑` and `↓` to flip records, and `←` and `→` to switch crates. Click a jacket to inspect it, drag it sideways to see the back, or click it again to carry it to the deck. |
| **Turntable** | Pull the record by its rim and drop it on the platter to cue it. Click the tonearm or press `Space` to start, pause, or resume. Use the deck buttons to go to the previous or next track, and drag the fader to set volume. |
| **Deck displays** | The front panels show the title, elapsed and total time, and audio format. Drag the seek bar in the track display to move through a seekable track. |
| **Album Details and Queue** | Click **Album Details** to see the track list. Use **+** to queue a track. Click or pull the **Queue** tab to open the drawer. Drag a row by its grip to reorder it, click its cross to remove it, or double-click a title to play it. |
| **Camera** | The room opens in **Front** view. Use **Cam** to switch to **Inclined**, `+` and `-` to zoom, or `F11` for fullscreen. |
| **Finishes** | Use the **Finishes** menu to set the **Floor**, **Rack**, and **Wall** independently. The default room uses lagoon marble, natural walnut veneer, and Painted Plaster 002. Choose from three wood floor patterns, three marble finishes, and four wall surfaces. |

[Watch the Archive and Now Spinning walkthrough](screenshots/vhinel-playback.gif)

## Install VHINEL

**Requirements:** Windows 10 or 11 (64-bit), foobar2000 v2 (64-bit), [Columns UI](https://github.com/reupen/columns_ui/releases), and [JSplitter](https://github.com/dima-lur/jsplitter/releases).

### Update a portable RhinE installation

1. Download this repository via **Code → Download ZIP** and extract it.
2. Close foobar2000. In the extracted `theme` folder, select the `assets` and `js` folders.
3. Copy them into the portable player's `foobar2000\profile\themes\audio-archive` folder. Merge the folders and replace matching files when prompted.
4. Start foobar2000 and open **Immersion** from the header.

### Install from this repository

With the repository extracted, run [`theme/install.cmd`](theme/install.cmd). If you have multiple foobar2000 installations, select the one you want to use. The installer can add Columns UI and JSplitter if needed. In foobar2000, add your music through **Preferences → Media Library**.

For future VHINEL updates, use this repository's files. The inherited in-app updater checks upstream RhinE releases.

## Upstream features and credits

VHINEL is based on [RhinE 2.3.0](https://github.com/ericzhang12111-cell/RhinE/tree/v2.3.0). It inherits library browsing, artist files, the playlist manager, synced lyrics, Signal and Classic visualizers, online music integration, and appearance settings. See the [user guide](GUIDE.md) and [upstream changelog](CHANGELOG.md).

Thanks to the RhinE authors and contributors and to the developers of foobar2000, Columns UI, JSplitter, and Blender. See [full credits](GUIDE.md#credits-and-licence). The theme is distributed under the [MIT License](LICENSE).

The wood floor and painted plaster textures are from [ambientCG](https://docs.ambientcg.com/license/). The natural walnut veneer is from [Poly Haven](https://polyhaven.com/a/natural_walnut_veneer). Both providers release these textures under CC0.
