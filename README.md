# Sing Together – your songbook

A local songbook for phones and computers. Add your own songs, organize them into categories, and create setlists. Songs and setlists are stored in the browser on each device.

## Music bingo

The separate music bingo app is available at [magnarauestad-ctrl.github.io/Sing-together/musikkbingo/](https://magnarauestad-ctrl.github.io/Sing-together/musikkbingo/). It runs in the browser; imported playlists are not uploaded or saved in this repository.

## Open the app

On a Mac, you can double-click `index.html`. To open it on a phone:

1. Connect the Mac and phone to the same network.
2. Double-click `Start Sing Together.command` on the Mac and leave the terminal window open. Python 3 must be installed. The previous `Start Samspill.command` launcher also works.
3. Open the address shown for the phone, for example `http://192.168.1.10:8765`, in the phone's browser. On the Mac, use `http://localhost:8765`.
4. Stop the server with Ctrl+C when finished. Use only a trusted network: others on the network can open the app and see files in the app folder. Do not put private files in that folder.

The phone and Mac each have their own songbook, and different browsers and addresses have separate storage. The app does not sync automatically. Use **Export backup** on one device and **Import backup** on the other. The exported filename includes the device's local date and time, for example `sing-together-songbook_2026-12-12_12-41-44.json`. Import replaces existing songs and setlists after confirmation. Back up regularly; browser data can be removed by the user or browser. A backup can be stored privately in, for example, iCloud Drive, but it does not update automatically.

## Publish on GitHub Pages

GitHub Pages is a public website. Upload only the app files, never backups, song files, passwords, or other private content. Songs added to the app remain on each device and are not uploaded to GitHub.

1. Create a repository on GitHub, for example `sing-together`. With GitHub Free, the repository must be public for GitHub Pages.
2. Upload `index.html`, `app.js`, `style.css`, `chord-diagrams.js`, `chord-diagrams.css`, `presentation.js`, `presentation-fit.js`, `presentation.html`, `presentation-screen.js`, `presentation.css`, `service-worker.js`, `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`, and `apple-touch-icon.png` to the root of the repository. Also upload the entire `vendor/pdfjs` folder, including its subfolders and files, preserving the folder structure. You can use GitHub Desktop. When uploading on the website, you may need to upload files in several batches.
3. Go to **Settings → Pages**, choose **Deploy from a branch**, select the `main` branch and `/ (root)` folder, and save. Once published, the address appears under Pages, usually `https://USERNAME.github.io/sing-together/`.
4. Open the address in Safari on the iPhone while online. Choose **Share → Add to Home Screen**, then open Sing Together from the home screen. Wait until the app says it is ready for offline use.
5. Export a backup from the old songbook and transfer it to Files on the iPhone. Import it in Sing Together opened from the home screen. Safari and the home-screen app may have separate storage, and import replaces the songbook in the receiving app.

Once prepared, the app and songs saved on the device can be opened offline. External websites, searches, and links still need an internet connection. The browser may remove local data or the app's offline files, so test offline access before use and keep backups separately. If storage is removed, open the app online again.

When updating the app files, also change the version in `service-worker.js` before uploading them. An update activates after all open app tabs and the home-screen app are closed and the app is opened again.

## Add songs

Choose **Add song**, or **Import file** for `.chordpro`, `.chopro`, `.cho`, `.chord`, `.chords`, `.pro`, `.txt` files containing UTF-8 text, and `.pdf` files containing searchable text. Separate categories with commas. Links already saved in older songbooks are retained.

In the song editor, **Add a category** adds a suggested style to the categories field; you can select several or type your own. For an existing or new song, open **Paste ChordPro**, paste the text, and choose **Replace lyrics**. This changes the editor only until you save; existing title and artist values are kept, while empty fields may be filled from ChordPro metadata.

When you paste into the empty lyrics field of a new song, the first two non-empty lines may fill empty title and artist fields. ChordPro title and artist directives are also recognized. This is a best guess: check the fields before saving. Existing field values and the pasted text are not changed.

When importing a PDF, Sing Together attempts to extract text locally on the device. It looks for explicit title and artist labels near the beginning, or assumes filenames like `Artist - Title - Chords.pdf` and `Artist - Title.pdf` are artist-first. Other filenames are used as the title when their meaning is unclear. These are guesses: review the title, artist, text and chord placement before saving, or after a folder import. Line breaks and order may also be incorrect. Only the text is saved, not the PDF file. Pages without text are reported; scanned PDFs without a text layer and password-protected files cannot be imported. PDFs can be up to 20 MB. If the PDF reader cannot start when opening the app directly as a file on a Mac, run `Start Sing Together.command` and use `http://localhost:8765` instead. PDF import requires an up-to-date browser, such as Safari 18 or later. [PDF.js](https://mozilla.github.io/pdf.js/) version 6.5.438 is included with the app, with its license in `vendor/pdfjs`. No PDFs are sent to an online service.

To create a file, choose **Add song**, enter a title and optional artist, and paste lyrics and chords. Choose **Download ChordPro** or **Download TXT**. Both files include the title and artist fields as ChordPro metadata, replacing any corresponding directives in the pasted text. The TXT file otherwise keeps the lyrics unchanged, while ChordPro attempts to convert recognized chord lines. Use the preview and check chord placement, especially with unusual formatting. Downloading does not save the song to the app; choose **Save song** to do that. You can also download from an existing song's edit window. Categories and links are not included in the song file; use a backup to preserve the entire songbook.

For multiple files, choose **Choose folder** and select a folder such as Downloads. The app finds supported files in the folder and its subfolders, then shows a list where you can select songs to import. Other file types and files that cannot be read are reported. PDF text can be checked and edited after import. Songs with the same title, artist, and text as an existing song are skipped; files with different content are kept. If new files are added, choose the folder again—the app does not monitor it automatically. The browser cannot read the folder without your selection. If folder selection does not work on your device, use **Choose files** instead.

ChordPro uses chords in square brackets, for example:

```text
{title: My practice song}
{artist: My band}
[C]Here are my [G]own lyrics
[Am]We play [F]together
```

You can also use plain text with chords on separate lines above the lyrics. The app tries to recognize chord lines; check the result, since ordinary text files do not always make chords unambiguous. Common chords and slash chords can be transposed. H is interpreted as international B; international B and Bb are used in the result. Choose **Lyrics only** to hide recognized chords. Guitar tablature and unusual chord formats cannot be transposed here. The PDF itself is not transposed, but recognized chords in text extracted from a PDF can be transposed.

When viewing a song, choose **Full screen** for a distraction-free view that fills the app, including on iPhone. Choose **Exit full screen** or go back to leave it. Long lines wrap to the available width; check the placement of chords and tablature with unusual formatting.

To add a Spotify recording, open **Edit**, use **Search Spotify by title and artist**, choose the correct recording, and copy its track link into **Spotify track link**. The song view also has a Spotify search link. The search opens Spotify with the title and artist already filled in; Sing Together does not retrieve or select search results. The saved link is optional and is included in backups and exported setlists, but not in ChordPro or TXT files.

The compact Spotify player appears at the top right of the song view when a track link has been saved. Use the player or **Open in Spotify**. The search sends the title and artist to Spotify when you open it; the embedded player connects to Spotify when you view a song with a saved track link. Both require internet access; Spotify controls availability and whether playback is complete or a preview, even for Premium users. Leaving the song stops the embedded player.

Choose a **Capo fret** in the song view to change the displayed chord shapes while keeping the sounding key. A ChordPro `{capo: 2}` directive sets the original capo position; without one, the original is assumed to have no capo. **Transpose** changes the sounding key independently. Choose **Save capo & transpose** to remember both settings for this song; otherwise changes are temporary. Saving does not alter the original lyrics or chords. Check unusual chord and tablature formats manually.

Pinch on the song text to adjust its size, or use the A− and A+ buttons. Pinch-to-zoom on the rest of the app is disabled, which also limits browser zoom for other interface elements.

On a phone, swipe right to go back and left to go forward through views you have visited. In a song opened from a setlist, swipe across the song text to move to the previous or next song instead; start near a screen edge (but not at the very edge) to navigate views. On a Mac trackpad, use a horizontal two-finger scroll over the song text to change songs, or elsewhere to navigate views. The browser does not reliably distinguish a trackpad from a horizontal mouse wheel, and its own edge gestures may take precedence. Horizontal scrolling in overflowing content is preserved, and gestures do not work inside the Spotify player or dialogs. The back and song navigation buttons remain available.

## Playing and sharing

Mark songs with the star and choose **Favorites only** to find them quickly. The **Dark mode** button switches the display; the preference is saved with the songbook. Favorites, saved capo and transpose, and the theme are included in backups.

Use **Start scrolling** and **Scroll speed** in the song view to scroll automatically. Stop with the button, by touching the song text, or with the mouse wheel. Scrolling also stops when leaving a song or switching full screen. Open **Guitar chord diagrams** to see a selection of common guitar shapes for the displayed chords. Unsupported chords are listed rather than guessed; diagrams use the selected capo and transposition.

### Present lyrics

Open a song and choose **Start presentation**. The app attempts to recognize headings such as Verse, Vers, Chorus and Refreng, and ChordPro section directives. It divides the lyrics into short parts and highlights the current part in the song. Check the division before presenting: heading detection is a best guess. Use **Previous part** and **Next part**, or leave **Follow song scrolling** enabled to follow the visible area as you scroll manually or automatically. Very long lines may span several parts; the entire original line is highlighted.

Open the song from a setlist to enable **Next song** in the presentation. If the next song has no lyrics, the presentation says so and you can continue to the following song. **Black screen** hides the lyrics and controls on the output; tap or click the black screen to show them again, or use **Show lyrics** on the controller. The screen stays black when changing songs until you reveal it.

Choose **Show lyrics here** for a large lyrics-only view with navigation buttons. With iPhone AirPlay screen mirroring, the phone and TV show the same view; the phone cannot show separate controls while the TV shows only the lyrics.

On a computer with a second display, **Open second screen** opens a separate window to move to that display. It works between windows in the same browser and origin, requires HTTPS or localhost and BroadcastChannel support, and may require allowing pop-ups. It does not connect a phone to a separate TV or sync different devices.

A Bluetooth pedal must act as a keyboard and send a detectable key. To use one button, select **Set one-button pedal** in the controller and press the pedal once while that window is focused. One press advances; two presses within 450 milliseconds go back. At the end or beginning of a song, the pedal moves to the next or previous song in the setlist if available. A single press waits briefly to allow for a possible double press. The key is remembered in this browser on this device, separately from songbook backups; use **Disable one-button pedal** to remove it. Arrow keys and Page Up/Page Down continue to work normally when they are not assigned to the pedal. Some pedals or browsers may not send usable keyboard events. Show or project only lyrics you have the right to use.

To share a setlist, open it and choose **Export setlist**. The JSON file includes the songs' text, categories, links and saved song settings, so share it only with people entitled to receive that content. On the other device choose **Setlists → Import setlist** and confirm. Import adds a new setlist without replacing the existing songbook; matching songs with the same title, artist, text, links and categories are reused with their existing settings, while other songs are added. A setlist file is not a full backup, and neither sharing nor backup provides automatic sync.

## Search and rights

Search opens NorTabs, Ultimate Guitar, or Lovsang.no in a new tab; the search term is sent to the chosen website. The app does not search or download content from these sites. Previously saved external links open at their source and cannot be transposed in the app. Use only files and lyrics you have the right to use, and respect website terms and any licenses.

[Ultimate Guitar's terms, section 5.4](https://www.ultimate-guitar.com/about/tos.htm), prohibit, among other things, automated extraction of content. Lovsang.no also has its own resources and possible rights associated with the songs; check its terms and any required licenses.
