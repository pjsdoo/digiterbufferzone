# The Digital Buffer Zone

An interactive web experience that walks you from a noisy video page, down a dark "corridor", into a distraction-free cinema screen.

Built with plain **HTML, CSS and JavaScript**. There is no framework and no build step.

## How to run it

YouTube videos only play when the page is served over `http://`. They don't play when you double-click the HTML file, because it then opens as `file://`.

Pick one of these:

- **VS Code:** install the *Live Server* extension, right-click `index.html`, then choose **Open with Live Server**.
- **Terminal:** in this folder run `python3 -m http.server 8000`, then open <http://localhost:8000>.
- **Online:** upload the folder to GitHub Pages, Netlify or Vercel.

## Files

```
index.html        Page 0: Today, an ordinary-looking to-do list that folds into a ticket
ticket.html       Page 1: Movie Ticket (input view + auditorium select + seat map)
theater.html      Page 2: The Video Zone (theater view)
css/today.css     to-do list styling and the fold-into-a-ticket animation
archive.html      ticket archive
css/archive.css   archive styling
js/archive.js     flip through past tickets, detail view
js/today.js       to-do logic (saved in localStorage), "That's a lot." prompt, the fold
css/ticket.css    ticket styling, per-hall ticket designs, tear animation
css/theater.css   fake video-site layout (grid/flexbox), darkness, screen, lock UI
js/shared.js      auditorium settings, seat layouts + YouTube ID extraction (used by both pages)
js/ticket.js      form logic, live ticket preview, "Ticket Issue" → tear → page 2
js/theater.js     scroll-to-fade engine, screen growth, lock, 4DX/ScreenX effects
js/ambience.js    cinema sounds: crowd & popcorn recordings looped with a crossfade, plus synthesised hum and 4DX rumble
audio/crowd.mp3   theater crowd recording (full 2:24, volume-levelled)
audio/popcorn.mp3 popcorn eating recording (a 1:30 cut from the 60-minute original, volume-levelled)
```

## The flow

1. **Today** (`index.html`): it looks like a plain to-do app. You write what you have to do today (the list starts empty on every visit; only "Back to today" from the theater keeps it). Once you stop typing: *"That's a lot. Step away from it for a while."* → **Take a break** folds the list into a ticket and the lights go down.
   After **Take a break**, a short **mood check-in** (then **Step away** starts the fold): Energy (Wired ↔ Drained), Head (Quiet ↔ Noisy) and What you need (Silence / Company / Escape). Saved as `dbz.mood`; the rules are in `js/shared.js` (`recommendedHall`, `moodLight`, `moodLine`):
   - recommended hall badge on the ticket page: Drained + Silence → Dolby, Drained + Escape → IMAX, Wired + Escape → 4DX, Company → ScreenX, otherwise Standard (any hall can still be picked)
   - a noisier head makes the corridor longer (600–1100vh) and brings up to 4 extra pings (mail, group chat…) that also have to be closed
   - drained = warm amber light, wired = cool blue (floor lamps and the dark room)
   - seat sounds: Silence = hall hum only, Company = a little of the crowd stays, otherwise hum + popcorn
   - one line written for the mood, on Today and before entering the lobby
   - the mood is saved with the ticket in the archive
2. **Box office** (`ticket.html`): link, auditorium, seat, ticket.
3. **Corridor** (`theater.html`): your own tasks pop up as notifications, ads, a note-to-self and a system alert. Everything else drifts away as you walk, but these you close yourself with their ✕. Until you do, they hold you at the start of the corridor (`GATE` in `js/theater.js`).
4. **Seat**: move the mouse around too much and *"The person next to you is giving you a look."* (`NUDGES`, threshold in `trackFidget()`).
5. **Stepping out to another tab** while in the seat pauses the film; coming back shows *"Your seat is still warm."* (click or Space to continue).
6. **Leaving** (Leave theater, or when the film ends): the lights come up and your tasks come back one at a time, then *"Ready when you are."* and a way back to Today.
7. **Ticket archive** (`archive.html`, linked from Today and the exit screen): every finished visit keeps its ticket in localStorage (`dbz.archive`): date, film, hall, seat, the to-dos you closed, and how long you rested. Flip through them (arrows, wheel or ← →) and click one to see it up close.

## How it matches the plan

| Plan | Where it lives |
|---|---|
| Paste a YouTube link, extract the video ID | `extractYouTubeId()` in `js/shared.js` handles watch, youtu.be, shorts, embed, live and a bare ID |
| Auditorium choice (IMAX / ScreenX / 4D…) with different ratios | `HALLS` in `js/shared.js`: Standard 1.78, IMAX 1.43, ScreenX (side walls play the film itself, blurred and kept in sync), 4DX (seat rumble), Dolby 2.39 scope |
| Seat picker | Step 03 on the ticket page. Each hall has its own layout (`seats` in `HALLS`), about a quarter of the seats are already taken (fixed per hall and day), and the chosen row and seat are printed on the ticket |
| Your seat changes the view | `theater.html?…&seat=F7`. Front rows get a bigger screen that sits slightly higher, back rows a smaller one (`seatScale` in `js/theater.js`) |
| "Ticket Issue" button + ticket tearing animation | `.tearing` / `.torn` in `css/ticket.css`. The stub tears off and falls, the screen fades to black, then page 2 opens |
| Different ticket design for each theater | `.ticket[data-hall=…]` rules in `css/ticket.css` |
| Page passes the ID to the next page | `theater.html?v=VIDEO_ID&hall=imax&seat=G9` |
| Scroll = buffer corridor, distractions fade and fly away | `render()` in `js/theater.js`. Every `.noise` element has its own start point (`data-start`) and direction (`data-fly`) |
| Entry speed set by the user's scroll speed | The visible progress follows the scrollbar smoothly, so slow scrolling means a slow walk in |
| Subtle cues of getting closer to focus | Floor lights that switch on one by one, a vertical Lobby → Corridor → Doors → Seat bar on the right, and short captions at the top. At the seat, "Find your seat" stays a moment, then "Enjoy." appears and the aisle lamps switch off |
| Only the video remains, the screen locks | At the end the page stops scrolling and the video sits alone in the chosen ratio. **Esc** steps back out, **Space** plays or pauses |
| Feedback: user-controlled "good" distractions (popcorn sounds, cinema white noise) | Sound follows where you are: the lobby crowd murmurs in the corridor and gets quieter as you walk; in the seat it fades out and hall hum + popcorn fade in (each with its own volume slider in the dock); stepping back out or leaving fades them away. Crowd and Popcorn play the real recordings on a seamless loop: each pass starts 4 seconds before the previous one ends and the two crossfade |

## Easy things to change

- **Add a hall:** add an entry to `HALLS` in `js/shared.js`. It appears on the ticket page automatically.
- **Seat layout of a hall:** change `seats: { rows, blocks, missing, breakAfter }` in `HALLS` (`blocks` are the seats between aisles, `missing` marks spots with no seat, `breakAfter` adds a cross aisle). IMAX, ScreenX and Dolby are scaled down from CGV Yongsan IMAX, CGV Wangsimni ScreenX and Megabox COEX Dolby Cinema. How many are taken: the `24` in `isSeatTaken()`.
- **Corridor length:** change `height: 700vh` on `body` in `css/theater.css`.
- **How quickly each distraction disappears:** change `DUR` in `js/theater.js`.
- **Crossfade length / sound levels:** `CROSSFADE` and `LEVELS` at the top of `js/ambience.js`.
- **Swap a sound:** replace the file in `audio/` and keep the same name, or change `FILES` in `js/ambience.js`.
- **The fake comments and recommendations:** edit `COMMENTS` and `REC_TITLES` in `js/theater.js`.

**After changing a CSS or JS file**, bump the `?v=` number on its `<link>`/`<script>` tag in `index.html` and `theater.html`, so browsers load the new file instead of a cached one.
