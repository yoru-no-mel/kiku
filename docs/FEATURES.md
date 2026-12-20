# Kikoeru — features and business rules

Kikoeru lets people browse and play locally owned audio works identified by DLsite RJ codes. An administrator connects folders and maintains the catalogue. Listeners share that catalogue but keep separate favourites, ratings, reviews and listening statuses.

This is a snapshot of existing behaviour for a single-app rewrite. It combines the local project with the [companion interface at revision 9613cdd](https://github.com/camemb3rt/kikoeru-quasar/tree/9613cdd3cafd309fc33b8d6c6e4d6f4ae502748f) linked from the project README. The bundled interface is older. Findings come from source review, not a live playback or provider test. [Version differences and edge cases](#9-version-differences-and-edge-cases) identify behaviours that should not be assumed to work end to end.

## Contents

1. [Access and saved state](#1-access-and-saved-state)
2. [Library and discovery](#2-library-and-discovery)
3. [Work details and files](#3-work-details-and-files)
4. [Favourites, reviews and progress](#4-favourites-reviews-and-progress)
5. [Playback and queue](#5-playback-and-queue)
6. [Lyrics and subtitles](#6-lyrics-and-subtitles)
7. [Library maintenance](#7-library-maintenance)
8. [Metadata and artwork](#8-metadata-and-artwork)
9. [Version differences and edge cases](#9-version-differences-and-edge-cases)
10. [Administration and preferences](#10-administration-and-preferences)

## 1. Access and saved state

| Who | Available actions |
| --- | --- |
| Signed out, authentication enabled | Sign in. A basic availability check also works without signing in. |
| User or guest | Browse, search, stream, download, manage personal marks and change their own password. No separate read-only restriction was found for guests. |
| Built-in `admin` | All listener actions plus folder management, scans, metadata refresh, configuration and account management. Administrative access checks the account name. |
| Authentication disabled | Everyone acts as `admin`, including for personal lists and maintenance. Production mode forces authentication on. |

- **Sign in:** both fields require at least five characters. Invalid input and incorrect credentials produce different errors. Successful sign-in is remembered in the browser. Default session lifetime is 30 days. An expired or invalid session sends the listener back to login.
- **Sign out:** confirm to clear the browser’s saved sign-in. Personal records stay with the account.
- **Accounts:** an administrator can list names and groups, create users or guests, change passwords and delete selected accounts. Duplicate names are rejected. A deletion selection containing `admin` is rejected as a whole. Deleting a user removes their personal work records.
- **First use:** a new library starts with a built-in administrator and no configured library roots. Add a root, save it, then scan to populate the Library.

### What survives closing the app?

| Scope | Information |
| --- | --- |
| Shared library | Root names and paths, works, files on disk, imported metadata, artwork, duration estimates, subtitle flags and application settings. |
| Per account and work | Favourite, personal stars, review text, listening status and last edit time. |
| Per browser | Sign-in, appearance, library layout and sorting, page size, personal-list sorting, seek intervals, media viewer preference, per-work folder choices and subtitle appearance. These preferences are not synced with the account. |
| Current browser session | Search terms, recent Random Work choices and sleep schedule. Page and search terms can also be restored from the current link. |
| Current player | Queue, selected track, elapsed time, playback mode and subtitle visibility. No account-level resume position or saved playlist was found. |

## 2. Library and discovery

### Browse

- **Library:** show the result count, loading state, numbered pages and a quick page jump. Default: card view, 12 works per page, newest first. Switch between cards, compact list and artwork thumbnails.
- **Cards:** show artwork, RJ code, release date, title, circle, available performer and genre labels, community statistics, duration, personal stars and indicators for all-ages content and subtitles. Thumbnails omit the detailed panel.
- **Sorting:** newest uses the work folder’s modification time captured on import. Other options are release date or RJ code in either direction, price in either direction, highest personal rating, highest community average, most sales, most reviews, all-ages first and random. Ordinary ties use newer release date, then higher RJ code.
- **Require Subtitles:** restrict results and count to works marked as containing at least one subtitle file. Turning it off includes both groups. It does not guarantee a subtitle for every track.
- **Random ordering:** use the same seed across pages of a result set. Resetting the view can change the seed. This is separate from Random Work and queue shuffle.
- **Random Work:** open one work’s detail page from the entire library, excluding the last three distinct random picks in this browser session. It does not start playback. If all choices are excluded, show a warning rather than automatically repeating one.

### Search and label directories

| Action | Result |
| --- | --- |
| Add a keyword | Trim surrounding spaces. Reject blank or identical duplicate entries. Show terms as removable chips; clear one or all. |
| Search multiple terms | Each term must match somewhere on the work. Within one term, a partial match in title, circle, tag **or** voice actor is sufficient. |
| Search by RJ code | Digits with or without an RJ prefix trigger an exact work-ID lookup. The first term containing digits short-circuits all other terms, even if the digits are part of a title. |
| Select a Library tag | Add it to the search or remove it if already selected. Highlight matching tag text. Library terms search across fields, unlike the tag-only filter in personal lists. |
| Browse Tags, Circles or Voice Actors | Show names and work counts in a cloud, with larger counts first and visual emphasis by frequency. Filter names by case-insensitive substring. Select a name to search the Library. |
| Follow a creator or performer | Use the displayed name as a search term. The `circle:`, `tag:` and `va:` prefixes are stripped; they do not restrict the field searched. |

**Example:** searching `rain` and `studio` can find a work tagged “rain” by “Studio North”. A work matching only “rain” is excluded. Adding `RJ123456` changes the search to that exact work.

## 3. Work details and files

A work represents one RJ code and one local work folder. It can contain multiple editions, formats and supporting files.

- **Details:** show cover, title, code, release, circle, performers, tags, duration, yen price, sales, community rating, rating count and star distribution, review count and a link to the DLsite product page. Personal stars and review actions are independent of provider statistics.
- **Actions:** toggle the heart, rate, change progress, write or edit a review, follow metadata labels, browse files and, for administrators, refresh online metadata.
- **File browser:** rebuild the nested listing from the current folder. Sort by relative folder, filename and extension, with folders presented before files. Show item counts and known audio/video durations. Use breadcrumbs or Root to move up.
- **Remembered folder:** a pinned default takes precedence over the last visited folder for that work. Unpinning restores last-folder behaviour. Validate the saved path against the current tree; without a usable choice, start at the root and descend through single-folder levels.
- **Availability:** missing root mappings and unreadable folders produce a file-list error. A file no longer in the work’s current listing cannot be streamed or downloaded. A catalogue entry alone does not guarantee the files are online.

| File family | Recognised extensions | Listener action |
| --- | --- | --- |
| Audio | MP3, OGG, OPUS, WAV, AAC, FLAC, M4A, MKA | Play, add to queue, play next or download. |
| Video | MP4, MKV, WebM | View in the gallery or open directly; download from the viewer. |
| Images | JPG, JPEG, PNG, WebP | View in the gallery, open directly or download. |
| Text and subtitles | TXT, LRC, SRT, VTT, ASS | Open as text or download. Only some formats synchronize with audio. |
| Documents | PDF | Download on selection. |

**Viewer:** when enabled, images and videos in the current folder form a gallery. Navigate with previous/next, thumbnails, wheel or keyboard (Page Down goes back, Page Up goes forward). Navigation stops at the ends. Toggle thumbnails or fullscreen, open the current file in a new tab or download it. Opening the viewer on a video pauses playing audio. With the viewer disabled, images and videos open directly. Actual playback depends on device format support.

### V2 media requirements

These requirements extend the current viewer. In V2, selecting a TXT or PDF opens it inside the app by default. Download remains a separate action.

| Media | Required behaviour |
| --- | --- |
| TXT | Read scrollable plain text with line breaks preserved. Previous File and Next File move between text files. |
| Images | View JPG, JPEG, PNG and WebP at a size that fits the screen. Previous File and Next File move between images and videos in the gallery. |
| PDF | Read in the app, zoom and see the current page and total pages. Previous Page and Next Page turn pages. Separate Previous File and Next File controls switch PDFs and open the selected document at page one. |
| Audio | Play, pause and seek **MP3, WAV and FLAC** files. Previous Track and Next Track follow the playback queue. |
| Video | Play, pause, seek and enter fullscreen for **MP4** video. Previous File and Next File follow the gallery. Stop the previous video when switching files. |

File navigation follows the current folder’s displayed order, skipping unrelated files and subfolders. Disable Previous at the first item and Next at the last; disable both for a single item. Apply the same boundary rules to PDF pages. Reading text or PDFs and viewing still images should leave audio playing. Starting a video pauses audio.

## 4. Favourites, reviews and progress

Each listener has **one personal record per work**. Different actions edit different parts of that record.

| Action | What changes | What stays |
| --- | --- | --- |
| Heart a work | Set favourite, creating a record if needed. | Stars, text and progress. |
| Remove from Favourites | Clear only the heart. Removing an absent heart creates nothing. | Stars, text and progress. |
| Quick rating | Set personal stars using the five-star control. | Heart, text and progress. |
| Set progress | Replace the previous status. Selecting the active status again on the detail page clears it. | Heart, stars and text. |
| Save the review form | Save stars, text and progress together. Reopening loads the previous values. | Heart. |
| Confirm **Delete** in the review form | Delete the entire personal record, including the heart and progress. | Shared work and other listeners’ data. |

### My Favourites

| View | Membership | Additional controls |
| --- | --- | --- |
| Favourites | Heart is on, even without stars or text. | Remove the heart directly. |
| Reviews | Positive stars **or** non-blank review text. A heart or progress alone does not qualify. | Optional minimum of 1–5 stars, inclusive. A text-only review drops out when a minimum is set. |
| Progress | Exactly the selected status: Plan to Listen, Listening, Completed, Replaying or Postponed. | Defaults to Plan to Listen. Clear progress directly or switch status. |

- Status is a manual classification. Playing or finishing a track does not automatically change it. There is no required order of progression.
- A work can appear in all three views. For example, removing a heart from a four-star Completed work leaves it in Reviews and Completed.
- In every view, type comma-separated tag fragments or click a tag to toggle it. Ignore empty terms and trim spaces. **Every term** must match a tag on the work. Highlight matching tags and allow individual removal or clearing. The combined filter accepts up to 100 characters.
- Sort by last personal edit, personal rating, release, community review count, sales or age classification. Reverse the direction where offered. “Favourited Time” uses the shared last-edit time, so changing progress or stars can move an item up.
- Load additional pages while scrolling until the filtered total is reached. Changing filters resets the list; responses for superseded searches are ignored. Personal lists use the application page size.

## 5. Playback and queue

### Starting and controlling audio

- Selecting a different audio file replaces the queue with the **audio files directly in the current folder**, in displayed order, and starts at that file. Nested folders and non-audio files are excluded. The current track’s play button toggles pause/resume.
- **Add to Queue** appends one track. **Play Next** inserts immediately after the current track. These actions allow tracks from different works and do not deduplicate them.
- The compact bar and expanded player share the current track. Minimize or expand without interrupting playback, view artwork and titles, return to the playing work, play/pause, seek by position, skip backward/forward, change volume and move between tracks.
- Manual previous/next stops at queue boundaries. Left/right arrows seek by the configured intervals; up/down adjust volume by one percentage point. The in-app volume slider is omitted on iOS.
- On supported devices, system media controls show the track, work and artwork. They support play, pause, previous, next, relative seeking and seeking to a position. Relative system seeks use the device’s requested interval or 10 seconds, bounded by the track duration.

### Queue editing and automatic playback

| Event | Result |
| --- | --- |
| Select a queued track | Start it. While editing, selecting a row does not start playback. |
| Drag to reorder | Keep the same playing item selected as its position changes. |
| Remove a track before the current item | Shift the selection back one position to keep the same track. |
| Remove the current item | Stop playback and reset selection to the first remaining position. |
| Clear the queue | Stop, remove all items and reset selection. |
| End of track: sequential | Advance, or pause at the end of the queue. |
| End of track: repeat all | Advance, wrapping from last to first. |
| End of track: repeat one | Restart the current track from zero. |
| End of track: shuffle | Pick a random queue position. The same track may be picked again. |

**Sleep Mode:** select a local clock time, confirm, replace or cancel it. The schedule is remembered for the browser session. During playback, when the local hour and minute match, pause and clear the schedule. This is a clock-time check on playback updates; if playback is inactive throughout that minute, it may be missed.

## 6. Lyrics and subtitles

1. **Catalogue detection:** any LRC, SRT, VTT or ASS file anywhere under a work marks it as having subtitles when local information is scanned.
2. **Track matching:** inspect the current files even if the catalogue flag is stale. Match in the same subfolder, ignoring case. For `01.mp3`, accept `01.lrc` or `01.mp3.lrc`, and equivalent SRT/VTT names. Use the first matching file in listing order. ASS counts for discovery but is not automatically synchronized.
3. **Timing:** use LRC timestamps directly. For SRT and WebVTT, use cue start times, combine multiline text into one line and ignore cue end times. A gap between cues may therefore retain the previous line.
4. **Playback:** reset subtitle state on track changes. Follow the audio position while playing, stop advancing during pause or buffering, and synchronize again after seeking or resuming. Missing subtitles leave audio available.
5. **Overlay:** show or hide available lyrics independently of playback. Drag by mouse or touch, adjust size from 12 to 56 using the slider or wheel and change colour in Settings. Default size is 20, colour purple. Remember position, size and colour in the browser. Keep the bottom edge steady when lines wrap; mobile exposes the size control without hover.

## 7. Library maintenance

### Which operation does what?

| Administrator action | Scope and effect |
| --- | --- |
| **Scan local files** | Reconcile configured roots, remove missing entries unless cleanup is skipped, discover new works, retry placeholder imports and recover missing artwork. Healthy existing works are generally skipped. |
| **Update audio information** | Refresh online metadata for all indexed works and retrieve missing covers. Does not discover new folders or recalculate local durations. |
| **Refresh metadata** on a work | Confirm, refresh only that RJ code, stream its logs, then reload details and artwork. Accepts numeric and zero-padded forms. |
| **Scan local file changes** | Recalculate file information, duration and subtitle availability for indexed works. Skip entries with no configured root. Does not import new works or fetch online details. |
| **Stop** | Cancel the active operation. Already saved changes remain; cancellation is not an undo. |

### Full scan sequence

1. Prepare the catalogue and cover storage, ensure the administrator exists and attempt any pending historical voice-actor repair.
2. **Clean up before discovery.** Unless skipped, remove works whose root name is no longer configured or whose saved folder no longer exists. Remove cached covers, label associations, unused labels and **all listeners’ personal records for those works**. Source media is not deleted.
3. Visit each named root. Default discovery depth is two directory levels below the root. A folder name containing uppercase `RJ` followed by digits is a work; use the first such code. Stop looking for other works below it. For example, `Drama/Title [RJ123456]/MP3` identifies one work, with MP3 as a media subfolder.
4. Report duplicate RJ folders and their paths. The catalogue represents one location per code; duplicate folders are not combined. Discovery failure on an unreadable root can stop the scan.
5. Save new works locally first, using the folder name, modification time, root and relative path, unknown circle and performer, and an initial non-adult flag. This makes local content discoverable while provider requests are pending.
6. Try online metadata, inspect local media, then fetch covers. A provider failure can leave a usable folder-name entry. A missing cover alone does not undo the import.
7. For existing works, retry full metadata when the title is blank, just the work code, or the circle is missing or Unknown. Otherwise recover missing artwork or skip the work. A regular scan is not a full recheck of changed files.
8. Report added, updated, skipped and failed totals. A finished scan can include individual failures.

**Example — moving a library:** if a root keeps its name and the same relative work paths exist at its new location, the saved works can still resolve. If the root is renamed or a work moves to a different relative folder, cleanup can remove the old entry before rediscovery. A temporary offline drive can have the same effect. Skipping cleanup retains stale entries; it does not automatically repair their paths.

### Duration and file changes

- Inspect audio and video recursively. Reuse a known duration only when the relative path and modification time still match and a duration exists. Recheck changed, new or previously unreadable files.
- For the work total, exclude paths containing `なし`, `無し`, `no`, `体験` or `反転` after lowercasing. This is a broad substring rule: even an unrelated name containing `no` can be excluded.
- Normalize filename stems for case, character width, spacing and selected punctuation. Count one duration per normalized stem across all folders and formats. Unknown durations contribute zero; round the total to whole seconds. Individual files remain playable regardless of whether they contributed to the estimate.
- Example: `MP3/01.mp3` and `FLAC/01.flac` both appear in the file browser but contribute only one `01` duration. Distinct tracks with identical stems may also be collapsed.

### Job status

Only one scan or refresh runs at a time through the administration controls. Busy controls are disabled. A single-work request is explicitly rejected if another job is active or the ID is invalid. Administrators can see main messages, active work logs, failures and result counts. Reopening the scanner during a job restores its current snapshot. A single-work refresh has its own dismissible status and log panel. Completion, rejection and connection failure are separate outcomes.

## 8. Metadata and artwork

- **Provider order:** try DLsite first, ASMR.one on failure, then HVDB. DLsite combines product information with current commercial statistics. Missing performers can trigger an additional HVDB lookup even when the rest of the DLsite page was readable.
- **Language:** English is the default. The administration screen also offers Japanese and Simplified or Traditional Chinese. The importer recognizes additional locale settings for Korean, French, German, Spanish, Italian, Brazilian Portuguese, Vietnamese, Thai, Indonesian, Arabic and Swedish. Unsupported DLsite locales fall back to English. A saved legacy Japanese setting is converted to English when configuration is read.
- **Restricted listings:** optional DLsite login cookies can expose otherwise missing tags, performers and release details. Recognized exports are JSON, Netscape cookie files and raw cookie headers. Changes are picked up without restarting. An empty cookie path disables this feature. Explicit language selections take priority over imported cookie values.
- **Refresh scope:** current statistics include sales, price, community review and rating counts, average, star breakdown and rankings. A full refresh also updates title, release, age flag, circle when valid, tags and performers. It replaces the work’s tag and performer associations, including placeholders. Personal marks are independent.
- **Selective maintenance:** narrower refreshes can update current statistics alone from DLsite, or additionally refresh performers, tags or age classification. The normal administration buttons request a full refresh.
- **Artwork:** maintain main, sample and 240×240 variants. For a translation, resolve the original artwork code first, then try the requested edition and finally ASMR.one. Main and sample lookups try JPEG and WebP; absent samples can use the main image. A missing resized image can fall back to the main JPEG.
- **Recovery:** unavailable artwork displays a placeholder. Scans and successful metadata refreshes retrieve missing variants, not unconditional replacements of existing covers. If all providers fail during a refresh, report failure rather than replacing the existing work with a new local import.

## 9. Version differences and edge cases

These are observations about the reviewed versions, not proposed requirements.

| Area | Observed difference |
| --- | --- |
| Interface versions | The local bundle predates several companion features, including the dedicated heart workflow, newer subtitle controls and single-work refresh controls. The feature descriptions above include the linked companion interface. |
| Manual cover upload | The companion offers administrators JPEG/PNG selection up to 10 MiB. The local project supports cover retrieval but has no matching upload action. Manual replacement is incomplete in this pairing. |
| “SFW only” | Orders all-ages works first; adult items remain in the results. The personal-list age options also sort. The main cards and detail view explicitly show unblurred covers. Neither option is an access restriction. |
| Compact list links | Some compact-list links omit the RJ prefix or use creator IDs where the current Library expects keywords. They can behave differently from card and directory links. |
| Single-work success | The interface treats a general finish notice as success. The job can report failed items before signaling an error, or finish with zero matches. The per-work log and counts give more detail than the banner. |
| Subtitle availability | Work-level detection, live track matching and synchronized playback use different rules. An ASS-only work or an unmatched file can pass the Library filter without displaying lyrics. |
| Review deletion | A confirmation labelled Delete in the review form removes all personal marks for the work. Removing a heart or clearing progress from its own list is narrower. |

## 10. Administration and preferences

| Area | Controls and rules |
| --- | --- |
| Library folders | Add or remove named roots and save the list. The form rejects duplicate names and duplicate paths. Saving changes and running a scan are separate actions. |
| Listener settings | Page size, integrated media viewer (on by default), subtitle colour, and independent rewind/forward choices of 5, 10 or 30 seconds. Default rewind is 5 seconds; forward is 30. |
| Appearance and navigation | Cycle light, dark and automatic system appearance. Use the navigation drawer, back control, Library, My Favourites, creator directories, Random Work, Sleep Mode and Settings. Administration is shown to the administrator. |
| Scan settings | Discovery depth 2, up to 16 parallel tasks by default, cleanup enabled. Configure provider language, proxy host and port, timeouts, retry count and delay. |
| Network failures | Default provider timeout 10 seconds, retry delay 2 seconds and up to five retries for requests with no response. A provider error response is not retried by that rule. |
| Access and delivery | Configure authentication where allowed, session lifetime, local-only access, listening port, compressed transfers, secure connections and reverse-proxy operation. Default port 5232; optional secure port 8443. Some settings take effect after restart. |
| Media delivery | Optionally hand off streaming and downloads to separate configured locations. Text streams can use character-set detection. TXT and LRC streams stay local even with handoff enabled; other subtitle streams may redirect. |
| Storage | Choose default or custom catalogue and cover locations. Default-location switches override custom paths. Configuration can be frozen to prevent edits from being written to disk. Administrative settings omit private signing values. |
| Updates and repair | Display the current version, optionally notify about newer stable or beta releases and provide a release link. Recent checks can reuse previous results. A pending historical performer correction prompts the administrator to open the scanner or defer. A scan attempts the online repair. |
| Existing libraries | On startup, initialize missing library data, apply applicable upgrade corrections and ensure favourites and catalogue details are available for older libraries. |
