# Changelog

## 0.6.2 — 2026-12-17

- **Tabby no longer goes silent in every new tab.** Quitting Terminal with sessions open could make macOS open it again with a tabby helper's environment, including the flag that tells tabby's hooks to do nothing. Every tab from then on had no name, summary, color or status. The flag now counts only while the helper that set it runs, apps tabby talks to never get its environment or the session's, and the clean-up after a session waits until a quitting Terminal is gone, so it isn't reopened.
- **The command that started Claude is never shown as a session's name.** Without a name from tabby, the island and focus mode could show `claude --dangerously-skip-permissions`, the title oh-my-zsh gives the tab. They show the name you gave the session, or its folder, instead.
- The GitHub Actions that test and release tabby are up to date (checkout 7, setup-node 7, attest-build-provenance 4).

## 0.6.1 — 2026-11-02

- **Tiling finds your windows again.** Once you've closed a Terminal window that was still running something, Terminal keeps the "terminate running processes?" sheet in its window list (seen on macOS 27), and asking it anything fails. Tabby's scripts stopped there: tiling said "Could not find the terminal windows of your sessions", and jumping to a session, ending one or setting its colors failed for every window listed after it. They now step over it. And when Terminal really can't be asked, tiling says that, instead of saying it found nothing.
- **Drag a file onto a covered window in focus mode.** A cover used to swallow the drag, so a picture or file you dropped on a session slid back. Drags now pass through to Terminal, which takes them the way it always does (the file's path at the prompt). The window under the mouse lights up, and the drop opens that session so you can carry on typing.
- **The island's Update button restarts the island on the new version.** macOS `pgrep` and `pkill` leave out their own ancestors, and the island runs tabby as its child, so an update swapped the app on disk under the old island, which kept running. Both calls now include ancestors (`-a`).

## 0.6.0 — 2026-10-12

Every session is on, the ones already open too. A third security pass. And tabby knows more terminals.

- **Sessions that were already open are on right away.** Claude Code loads a plugin's hooks only when a session starts, so ten sessions open at install time used to need `/reload-plugins` each, or a restart. Hooks in `settings.json` do reach running sessions, so setup now adds tabby's hooks there for those sessions only: they get their color at once, and their name, status and `/tab` with the next prompt. In every other session the hooks stop before Node starts, and they're taken out of `settings.json` by themselves when the last of those sessions ends (`tabby uninstall` takes them out too). `tabby adopt` does the same any time, and `tabby doctor` offers it when it finds a session tabby isn't tracking.
- **Tabby Island's download is signed.** The release workflow signs the zip with a key only it holds (Ed25519), and tabby checks the signature against the public key it ships with before unpacking anything; a zip that doesn't match is thrown away, and tabby builds the island from source instead when it can. The `gh attestation verify` call is gone: it needed `gh`, and it told GitHub which account was installing tabby. A zip of your own (`TABBY_ISLAND_URL`) is honored only outside Claude Code, where a project's settings can't set it.
- **Tabby Island runs tabby's scripts only when you click.** Whatever it runs acts with its macOS permissions, so it no longer starts an update check on its own: Claude sessions do that, and the island reads what they found (or checks when you click Check Now).
- **Text that could disguise a name is taken out**: zero-width characters, line separators, fillers and tag characters, and every folder path and name `tabby` prints is cleaned of escape codes (a folder named to set your clipboard couldn't, through `tabby new --list` or `/tab resume`).
- **Less kept, for less long.** A folder's remembered color goes after 90 days unused, and `tabby uninstall --purge` deletes `~/.claude/tabby` as well.
- **Smaller hardening.** `tabby procs stop` checks a process's start time again right before force-quitting it. Awake ignores its test stand-ins inside Claude Code and refuses to run instead. Installs and updates without git fetch the latest release, not `main`.
- **Terminals.** VS Code or Cursor opened from an iTerm2 or Ghostty shell is no longer taken for iTerm2 or Ghostty: the terminal's own `TERM_PROGRAM` decides. GNU screen and Zellij are recognized. tmux commands go to the session's own tmux server, and colors use pane options. Terminal.app before macOS 26 gets 256-color status lines, since it can't show 24-bit color. `tabby doctor` warns when an iTerm2 profile doesn't let programs set the title. Sessions started before tabby get their real terminal, and the island brings the right app forward for terminals it can't script, instead of opening Terminal.app. Checked against iTerm2 3.7.4: its scripting dictionary is unchanged for what tabby uses, and its documentation still lists the tab color and color codes tabby sends.

## 0.5.1 — 2026-10-11

- **A sturdier first start for Awake.** After macOS writes the permission file, tabby now checks it the way sudo does (owned by root, not writable by everyone) instead of asking for one exact mode, then confirms with sudo itself that the two commands run without a password. A stricter check could have stopped a first start that would have worked.

## 0.5.0 — 2026-10-11

Close the lid and Claude keeps working. And for anyone who'd rather keep the notch empty, tabby can live in the menu bar.

- **Awake: keep your Mac running with the lid closed.** A Mac sleeps when you close it, and every Claude session on it stops mid-turn; `caffeinate` only prevents idle sleep. Click the new cup in the island (or `/tab awake 4h`, `tabby awake done`, **Keep Awake** in the menu-bar menu), pick 1, 2, 4 or 8 hours, and close the lid. With **Sleep as soon as every session is done** ticked (the default), the Mac sleeps again as soon as no session has worked for 5 minutes, and the hours are only the most it may take. Sleep also comes back on below 10% battery on battery power. A watcher keeps time, and the island, every new session and `tabby doctor` check on it, so a crash or a restart never leaves sleep off. While it's on, a small orange cup sits beside the dots and in the menu bar; the Awake page shows a ring with the time left, **+1h** and **Stop**; and if it ends while the lid is closed, the island tells you when you open it: "Sleep is back on · Every session is done · 4 sessions worked · at 3:12 AM".
  How: only `pmset disablesleep` keeps a closed Mac awake, and it needs an administrator. The first time, macOS asks for your password once (its own prompt, through `authopen`), and tabby adds `/etc/sudoers.d/tabby-awake`, checked with `visudo` first, which lets your user run exactly `/usr/bin/pmset -a disablesleep 1` and `… 0` without a password. Nothing else runs as root. `tabby awake forget` takes it back. See SECURITY.md.
- **Menu bar mode: no island at the notch.** Choose **In the menu bar** in Settings › General (or **Menu Bar Only** in the menu-bar menu, `tabby island menubar`, `/tab island menubar`). The cat in the menu bar then shows a dot per session (a ring while one works, amber when one needs you, red on an error, dimmed on your turn) and the number waiting. Click it and the whole island drops down under it as a card, with every page and button; click elsewhere or press Esc to close it. Right-click it for the menu. "Done" and "needs you" news drops from the icon as a small pill. If the menu bar is full and the icon would hide behind the notch, tabby moves it next to the system icons. Turning the island off in an older version now means menu bar mode.
- **A word when context runs low.** When a session passes 80% of its context window, the island says so ("Refactor auth middleware · 80% context · a good moment for /compact or a fresh session"), and again at 95%. Once per session and level; click it to open the tab.
- The island's toolbar keeps the session count out of the way when a narrow view is short of room, instead of overflowing.
- The website's island pills no longer push the page sideways on a phone.

## 0.4.4 — 2026-10-10

Stale processes, a session history, and finished sessions that say what they are.

- **Stop stale processes in one click.** The island's new **Processes** page (the chip in the toolbar, or `tabby procs` / `/tab procs`) lists the dev servers on localhost, leftovers from sessions you closed, and anything else your terminals started that's using CPU or memory: what it is ("vite :5173"), its project and session, and what it uses. **Stop all** stops the stale ones: what a closed Claude session left running, dev servers and scripts left behind by a closed terminal, and those of a session that has been idle for 2 hours. Databases, VMs and tunnels you started are listed but never counted as stale. Each row has its own stop button. A badge counts the stale ones, and when leftovers weigh 500 MB or more the island says so once. Launchd services, apps, Claude and its MCP servers are never listed; see SECURITY.md for what it reads.
- **History, with one click back.** The new **History** page (the clock, or `tabby history`) lists the sessions you ran in the last 30 days, newest first, with their project and what they were about. Click one and it opens in a new window right where it ended (`claude --resume` in its folder, same name and color, permissions skipped only if it ran that way); one that's still open comes to the front. `tabby resume 3` or `/tab resume <name>` does the same.
- **"tabby-44 is done" is gone.** When tabby hadn't named a session yet, the island fell back to Claude's stand-in name (the folder plus two hex digits). A session now gets a name from your first prompt right away, until the AI name arrives, and the island never shows the stand-in. The announcement also grows a second line with the project and what Claude did ("web · The checkout spec now waits for the cart request: 20 runs passed"), and stays up a little longer to read it.
- AI names no longer end on a dangling word ("Tabby Process Killer And").

## 0.4.3 — 2026-10-08

A second security pass, this time adversarial: what a hostile neighbor on the same machine, a hostile transcript or a replaced download could do. One finding mattered, and it's fixed.

- **The naming request can no longer be redirected by a shared folder.** The Haiku call ran in the system's temporary folder, and Claude Code reads a project's `.claude/settings.json` from wherever it runs, even with `--safe-mode`. On a machine where `/tmp` is shared (Linux, or a Mac over SSH), another account could plant one there with an `env.ANTHROPIC_BASE_URL`, and every naming request, your Claude login token included, would have gone to that address. tabby now passes `--setting-sources user` (only your own settings) and `--strict-mcp-config`, and runs the call in `~/.claude/tabby`, which is yours alone. A single-user Mac with a normal login was never exposed (its temporary folder is private), and a test holds the fix in place.
- **Tabby Island's download is checked against its build attestation** when GitHub's `gh` is installed: `gh attestation verify` has to agree that this zip came out of this repository's release workflow, or it's thrown away. The checksum next to the zip only ever caught a damaged download. Without `gh` nothing changes; `TABBY_NO_ATTEST=1` skips the check.
- **Every file under `~/.claude/tabby` is now yours alone**, not only the ones written since 0.4.0: logs, the Node path, old session records and settings backups are tightened the next time tabby runs, and only the five newest `settings.json` backups are kept (a backup can hold keys).
- **"Skip permissions" in quick launch no longer sticks.** Ticking it applied to every later launch, in any folder; it now applies to that launch, and **Start with "Skip permissions" ticked** in Settings › Windows is the one way to make it the default.
- The island hands `CLAUDE_CONFIG_DIR` to the tabby commands it runs, so a custom Claude folder works from the island too. The per-tool hook reads the session id from the hook's own field, never from a tool's input. The installer's log and the Node path are private from the first write. GitHub Actions are pinned to commits.

## 0.4.2 — 2026-10-08

Tiling is easier to understand, shows its progress, and leaves every window in its own color.

- **The island says what its buttons do.** Rest the pointer on a toolbar control (Tile, the views, Settings, Update) and a card under the toolbar says what it does, with its shortcut. macOS tooltips almost never showed over the island, since it's rarely the active app. The tile button now has a clearer icon and says **Tile**, and the tile menu opens with what tiling does.
- **Focus mode shows the gist when Claude is done, not a wall of text.** A window Claude finishes in keeps its cover: how the reply opens, the question it ends on (in the session's color), how long the turn took and a **Show full reply** button. It's read from the transcript on your Mac; nothing is sent anywhere. This is now on whenever Focus mode is; untick **Stay covered when it's your turn** in Settings › Focus, or type `/tab focus-mode idle off`, to see the whole reply at once.
- **Focus mode says what Claude is doing**, not just "working": the step under way ("Editing tile.js", "Run the test suite", "Searching for “retry”"), the task from its task list on the line below, and the same for each subagent. The time left reads "~2m left" beside how long it has run.
- **A calmer toolbar:** the theme button is gone from the island. Set the theme for every tab in Settings › General or from the menu-bar icon; each session's own theme is still in its row menu (or press T with the keyboard).
- **Tiling shows its progress.** Tiling can take several seconds (Terminal comes forward, tabs are split into windows, windows leave full screen), and the island used to show nothing until it was done. The collapsed island now shows each step with a ring that fills as it goes ("Splitting tabs · 2 of 4", "Placing 4 windows"), then "Tiled 4 windows". This works for `/tab tile` too, and the Tile button shows the ring while the island is open.
- **Each tiled window gets its own color.** After tiling, tabby picks the colors as a set: every window a different hue, windows side by side as far apart as the theme allows, calm hues first. Colors you picked yourself stay, and tiling again doesn't reshuffle a set that's already good. In `themes` mode each window also gets its own theme. Turn it off with **Give Each Window Its Own Color** in the tile menu, in Settings › Windows, or with `/tab tile colors off`. `tabby tile --dry-run` lists the colors it would pick.

## 0.4.1 — 2026-10-06

Tiling fixes:

- **Windows no longer overlap on a second display.** macOS reports a second display's usable area without its menu bar (every display has one when displays have separate Spaces), so the first row was placed under it and pushed down into the next. tabby now leaves the menu bar out itself.
- **A window Terminal rounds up fits its cell.** Terminal sizes windows in whole rows and columns, sometimes one more than asked; such a window overlapped the one below. tabby now asks for a little less until it fits.
- **No false "Allow Accessibility".** When sessions were left in place because their windows sit on another desktop or in full screen, the note mentioned Accessibility and the island read it as a missing permission, asking you to allow what was already allowed. The note now says what happened, and the island asks for Accessibility only when the permission is really missing.
- **Windows on another desktop come along more often.** Before Terminal is brought forward, the windows that aren't on screen are made its front windows, so macOS switches to their desktop rather than staying on one that already shows a Terminal window.

## 0.4.0 — 2026-10-05

tabby is now labeled **beta** (the website, the README, the island's Settings and About).

**Focus mode can stay on when it's your turn.** Tick **Stay covered when it's your turn** in Settings › Focus, or type `/tab focus-mode idle on`. When Claude is done, the window keeps its cover: the topic, one line saying it's done and how long ago, and a **Your turn** button in the session's color. Click it to open the window and reply.

- Windows where Claude asks a question or hits an error still open on their own, and the window you're typing in is never covered.
- The Settings preview shows both states in turn while the box is ticked.
- It's off by default: without it, Focus mode works as before.

**Privacy and security audit.** Every part was read for what it sends, stores and trusts. Nothing was sending your content anywhere it shouldn't, and these are fixed:

- **tabby's files are yours alone.** `~/.claude/tabby` (session names, the last few prompts, settings, the log) is now readable only by your account; existing folders are tightened the next time tabby runs.
- **The naming request sends less.** It no longer includes the folder's path, only its name, and the prompt is passed on stdin, so other accounts on the machine can't see it in the process list.
- **`namer heuristic` and `off` now always mean no model call.** `/tab auto` and `/tab reset` used to ask the model anyway; with `heuristic` they name the tab on your machine.
- **Names can't carry control characters into a terminal.** Titles and summaries from the model, folder names, `--tab` names and Claude's own session names are stripped of escape sequences and bidi overrides before they reach a title, the status line or `tabby ls`. In tmux, `#` in a name is no longer expanded.
- **A broken `settings.json` is left alone.** If it isn't valid JSON, setup no longer rewrites it. A symlinked `settings.json` stays a symlink and keeps its permissions.
- **`/tab` runs no shell when its hook is off.** The fallback command no longer pre-approves `sh`; it says how to turn tabby back on.
- **The installer** pins the Node.js it downloads (when a machine has none) to one version with its SHA-256 written in the script, and can't act on a download that was cut short.
- **Tabby Island** validates what it reads from session files before using it: a tty must be a device path, a transcript must be a regular file inside Claude's projects folder, and numbers of any size no longer crash it. It no longer writes command arguments to the system log, a hand-edited shortcut needs ⌃, ⌥ or ⌘, and it never falls back to running a CLI from `~/Dev/tabby`.
- **Releases** are built only from commits on `main`, their files are never replaced, and each zip has a build attestation: `gh attestation verify TabbyIsland.zip --repo 0xNtive/tabby`.
- **A test keeps it that way:** the build fails if network code appears anywhere but the updater and the island download, and the island has none at all.

Known and not fixed yet: Tabby Island isn't notarized (the project has no Apple Developer ID while in beta). [SECURITY.md](SECURITY.md) says what that means and what tabby trusts.

**Website.**

- A new social card, and a search pass: title, description, structured data, `robots.txt`, a sitemap and `llms.txt`.
- No third-party requests except the GitHub star count: fonts are served from the site, and a Content-Security-Policy blocks everything else.
- The pattern behind "Let Claude install it" no longer runs under the text.
- The answer to "What leaves my machine?" now lists exactly what the naming request contains.

## 0.3.2 — 2026-09-28

Tabby Island fixes from the adversarial review:

- **End Session can't be double-clicked through.** The red button in the confirmation waits a moment (longer than a double-click) before it takes a click, and looks dimmed until then.
- **Focus mode:**
  - covers stop below Terminal's tab bar, so tabs stay visible and clickable (it now knows which windows have tabs);
  - a full-screen window under the notch is recognized;
  - subagents that finished, hit an API error or were interrupted no longer show as running;
  - spinners only tick while a cover can be seen;
  - clicking a cover opens the session that window shows now, and only real session windows count as "the one you're typing in".
- **Nothing keeps running after Settings closes.** The Focus preview's spinner and the once-a-second permission check used to run on after the window closed. The status file is only written when something changes.
- **Permissions:**
  - "Ask Again" for Terminal, iTerm2 or System Events no longer resets every other Automation permission. It opens System Settings › Automation at the right switch.
  - "Allow All" only shows while there's something it can ask.
  - Background checks keep going, so a terminal opened later is noticed.
- **Quick launch** finds a recent folder typed as a full path (or with a trailing slash), and lists up to 200 folders.
- **A failed End Session is announced** in the island, not just shown in a card that can disappear.
- **The island follows `CLAUDE_CONFIG_DIR`** (setup records it), for sessions, its status file and updates.

## 0.3.1 — 2026-09-28

**Update from wherever you are.** When a new version is out, Tabby Island shows an **Update** button (also in its menu-bar menu and Settings › General › Updates), a new Claude session mentions it once a day, and `/tab update` or `tabby update` get it from Claude or a terminal. An update gets the plugin, refreshes the parts of setup you have (nothing you turned off comes back) and the island, which restarts on the new version. `tabby update --check` only looks. The check asks github.com for the latest release at most every 6 hours and sends nothing about you; `tabby config updateCheck false` turns it off.

**Fixes from an adversarial review of 0.3.0:**

- **The terms prompt couldn't be answered on a Mac.** With `curl … | bash` (and `tabby install` in a shell), it said "Nothing was changed" before you could type. It waits for your answer now, and CI answers it through a pipe on every change.
- **A `claude` alias broke every new terminal.** With `alias claude='claude --dangerously-skip-permissions'`, or Claude Code's old local installer, tabby's shell lines were a syntax error. They work alongside the alias now, and `tabby new --color/--theme` reach the new session.
- **Tabby Island installs are safe to run at once and never go backwards.** Before, an island that was ahead of its release could be re-downloaded and restarted on every session start, and two installs at the same time could corrupt it. Now it's one install at a time, the copy is made before the island quits, and an older download never replaces a newer island.
- **doctor respects your choices.** An island you skipped (`--no-island`), a login item you turned off, or an island you quit is reported, not "fixed". A missing island is a warning, not a failure.
- **Uninstall is honest.** It finds `claude` like the installer does and says when the plugin wasn't removed. It leaves `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` alone if you had set it before tabby.
- **Installer:**
  - `CLAUDE_BIN` for a Claude Code in an unusual place;
  - every plugin error is shown, not just the last;
  - an install made without git switches to GitHub once git works, so it keeps updating;
  - Node found through a version manager is remembered as its real binary, so hooks keep working in projects pinned to an old Node.
- **`CLAUDE_CONFIG_DIR`:** the install guide, the "fix tabby" skill and the island follow it.
- **Safer launching.** `tabby new --dangerous` refuses a folder it only guessed from part of its name, and `--dangerous=false` means off. `tabby ls` numbers sessions (for `tabby focus 2` and `tabby tile --only 1,3`), `tabby tile active` and `/tab tile screens` work, and `tabby new --list --limit` shows more folders.
- `tabby island login --off` no longer stops the running island, and `tabby island stop` sticks until you start it again.

## 0.3.0 — 2026-09-28

**Install, fireproofed.** A fresh install could fail on a Mac that isn't set up like a developer's: Claude Code's own installer ships without Node.js, the island had to be compiled with Xcode's tools, and a failure printed one easy-to-miss line.

- **Let Claude install it.** Paste "Install tabby for me: run `curl -fsSL https://claude-tabby.vercel.app/install.md` and follow it." into Claude Code. Claude shows you the terms, runs the installer, checks every piece and walks you through the Mac permissions. Later, "fix tabby" does the same checks (a new `doctor` skill).
- **`tabby doctor`** checks every part of the install and gives the fix for each: a command to run, or what to do. `--json` is what Claude reads.
- **The installer** (`curl -fsSL https://claude-tabby.vercel.app/install | bash`):
  - finds Claude Code and Node.js wherever they're installed;
  - sets up a private, checksum-verified Node.js 22 when there's none;
  - installs without git when a Mac has no developer tools;
  - logs every step to `~/.claude/tabby/install.log` and never hides a failure;
  - ends with `tabby doctor`.
- **Node.js, found anywhere.** Hooks, the status line and the `tabby` command start through a small launcher that finds Node.js (Homebrew, nvm, Volta, mise, fnm, asdf or the private copy), so Claude started from the Dock or an editor works too. With no Node.js at all, hooks stay silent and a session start says how to fix it.
- **Tabby Island arrives ready to run.** It's downloaded from the GitHub release (universal, SHA-256 checked) into `~/Applications`, opens at login, and starts with your Claude sessions. When tabby updates, it fetches the matching island in the background. Building it locally is now only the fallback.
- **Permissions that always prompt.** macOS only asks about an app that's running, and the island never started Terminal first, so its Allow button could do nothing. Now it starts the app first. It also asks only for what your terminal needs (nothing for VS Code, Cursor, Ghostty or Warp; iTerm2 has its own card), has **Allow All**, and keeps checking in the background until everything is allowed.
- `/tabby:setup` also installs the island on a Mac, and `tabby uninstall` now removes the island, its login item and the private Node.js too. The terms prompt takes Enter for yes.

**Focus mode.** While Claude works, each Terminal window you're not in shows only its topic in a big box, with one line per running agent (Claude and its subagents): a spinner, what it's doing, and for how long. A window opens again when Claude needs you or it's your turn, and the one you're typing in is never covered. Settings › Focus, the menu-bar menu, or `/tab focus-mode on`.

**Hover a session for the full picture.** In every mode, resting on a session opens a dropdown with what it's doing or waiting for (and what to do about it), its current task, summary, your last prompt, tokens and cost, folder and terminal. Before, hovering changed little, and nothing for sessions tabby hadn't tracked yet.

**End a session from the island,** from its dropdown or right-click menu. It always asks first, names the session, and checks it's really that Claude process before stopping it. Then it closes the tab (iTerm2 by script, Terminal.app by a clean `exit`).

**Your screens, your choice.**

- Tiling knows every display: the screen you're on, all of them, or the ones you pick in Settings › Windows. Pick only a vertical monitor, for example, and your main screen stays free. Sessions spread by screen size, and a portrait screen stacks rows.
- Tile every session, only the active ones (working or waiting on you), or pick them: **Tile Active Sessions** and **Choose Sessions…** in the tile menu; `tabby tile --active`, `--only 1,3,auth`, `--screens`; `/tab tile active`.

**Quick launch.** ⌃⌥L (or **New Session…** in the menu-bar menu) opens your recent and most-used folders. Type to filter, add a name, press Enter, and a new window runs Claude there, on your chosen screen. **Skip permissions** (⌘D) adds `--dangerously-skip-permissions`; it's remembered and warns you while it's on. `tabby new <folder or recent name> [--dangerous]`, `tabby new --list`.

**Open source housekeeping.** A new README, issue and pull request templates (bug reports ask for `tabby doctor`), a security policy, a code of conduct, a contributor guide with the architecture and release steps, and CI that runs the whole installer on clean macOS and Linux machines.

## 0.2.13 — 2026-09-27

- **Working or idle, at a glance.** A working session's dot now turns inside a ring of its own color, a session waiting for your next prompt rests dimmed, and one that needs you keeps its amber ring. Every row says it in words too: "Working 3m", "Your turn", "Needs you" or "Error", each in its own color, in all three modes.
- **Progress, not context, gets the bar.** A working session shows how far along it probably is, and how long it has left:
  - "2 of 5 tasks · ~3m left" when Claude keeps a task list; Detailed mode (and hovering in Standard) shows the task it's on;
  - otherwise "~2m left · usually 6m", from how long that session's turns take;
  - "Longer than usual (6m)" once it runs past that.
- **How the estimate is made:**
  - tabby's hooks now time every turn, leaving out time spent waiting on you (a permission, a question), and keep the last 24;
  - until they've timed three, past turns come from the transcript's timestamps, read once and then only as it grows;
  - a brand-new session starts from every session's median.
- **Context used is a percentage** with a small ring: amber from 70%, red from 90%, with tokens and cost beside it in Detailed mode. Claude's status line and `tabby ls` show it as a number too, instead of a bar.

## 0.2.12 — 2026-09-27

- **The island's controls moved to the top,** right under the notch: the session count, the mode picker, tiling, the theme for every tab and the Settings cog. The island grows downward, and rows open up as you hover them, so a bar at the bottom moved while you reached for it. The top never moves, and it's where the pointer comes in.
- The keyboard hint still shows at the bottom while the island has keyboard focus.

## 0.2.11 — 2026-09-26

- **No surprise permission prompts.** The island talks to Terminal (tab titles, the watermark's windows) only once macOS allows it. Before, the first background read could pop up macOS's "control Terminal" prompt at launch, in the middle of the setup window. Now every prompt follows a click: Allow in the setup window, Settings › Permissions, the Watermark pane, or clicking a session.
- Once Terminal is allowed, the island reads its tabs right away, so watermarks appear within a second.

## 0.2.10 — 2026-09-26

- **A setup window, like installing a Mac app.** It's in tabby's colors and has three steps:
  - **Welcome:** what the island, tiling and the watermark do.
  - **Permissions:** Accessibility, Control Terminal, Control System Events and Open at login. Each has an Allow button, and its status updates live (Allowed, Waiting…, Not allowed) as you answer macOS.
  - **You're set:** the shortcuts to start with.
- **When it opens:**
  - The installer and `/tabby:setup island` open it.
  - It shows once on the island's first launch, without taking focus from what you're typing in.
  - `tabby island onboarding` and **Setup & Permissions…** in the island's menu open it again.
  - Closing it shows "tabby lives here" in the island.
- **Getting past a refused permission.** A denied permission offers Ask Again, which clears the island's old answers so macOS asks again, and Open System Settings. This also fixes permissions left over from builds before 0.2.5.
- **Settings › Permissions:** the same live checks, any time.
- **A Settings cog** in the expanded island's footer. In the narrow Minimal mode, the theme button shrinks to its icon to make room.
- The Automation prompt explains what the island does with Terminal: tabs, titles, the watermark and tiling.

## 0.2.9 — 2026-09-26

- **Watermark.** Tabby Island writes each Terminal.app session's topic in large, faint letters across its window, in the session's color.
  - Clicks and typing go straight through, and the island never takes focus.
  - It follows the window: it fades while you drag or resize, and comes back when you let go.
  - Background tabs, minimized windows and other desktops don't show it; full-screen windows get it on their own desktop.
  - Turn it on or off with ⌃⌥W, `/tab watermark on|off`, or the island's menu. Strength (18% by default), size, color and position are in Settings.
  - It asks Terminal which window shows which session, so macOS asks once to let Tabby Island control Terminal.
- **Settings window** (⌃⌥, or the menu-bar icon). It has three panes:
  - **General:** the island, mode, announcements, open at login, and tabby's own settings (theme for every tab, background tint, title marker, tab names, animation, Terminal.app titles);
  - **Watermark**, with a live preview;
  - **Shortcuts.**
- **Every shortcut can be changed.** Click one in Settings › Shortcuts and press the new keys. Delete removes it; Restore Defaults brings the originals back. New shortcuts: ⌃⌥W watermark and ⌃⌥, Settings; in the island, W and , do the same. They're saved as `islandShortcuts` in config.json.
- **Open at login** now runs the launcher, so it keeps working after an update. Before, it pointed at one version's folder.
- **Faster reads of Terminal's tabs.** Titles and windows come in three Apple events for all tabs, instead of a few per tab: about 6× faster, in the island and the CLI.

## 0.2.8 — 2026-09-26

- **Install in one line:** `curl -fsSL https://github.com/0xNtive/tabby/raw/main/install.sh | bash`.
  - It adds the plugin to Claude Code and runs setup, which shows the terms first.
  - On a Mac it also builds Tabby Island and asks macOS for Accessibility, which tiling needs.
  - `bash -s -- --yes` accepts the terms without a prompt, and `--no-island` skips the island.
- **`tabby island accessibility`** restarts the island and asks macOS for the permission again. Use it when tiling says Accessibility is missing but System Settings shows it on.
- **A new logo.** An orange tabby face whose forehead stripes are tabs, drawn as a vector. The island's cat and the app icon use the same shapes, and the cat still blinks.
- **A new website** at https://claude-tabby.vercel.app:
  - generated art: a wall of terminals that lights up under your cursor, with a short looping animation;
  - real Tabby Island renders, the tile grids and 18 of the themes;
  - the one-line install.
- `TABBY_SNAPSHOT_BACKDROP=none` renders island snapshots on a transparent background.
- The terms' website clause is worded more simply. Nothing in it changed, so there's nothing to accept again.

## 0.2.7 — 2026-09-26

- **Tiling handles full-screen windows.** A full-screen window lives on its own desktop, so it was never on screen next to the others, and resizing it only shrank it inside its own black desktop.
  - With Accessibility, tabby now takes each session window out of full screen, waits until it's back on the desktop, splits its tabs, then arranges them all.
  - Without Accessibility, full-screen windows are left alone, never shrunk.
  - Accessibility only lists the current desktop's windows, plus a title-bar strip in full screen, so tabby finds a window by its title or frame, not by position in that list.
- **`/tab tile` gets 60 s** in its hook. Switching desktops takes a moment per window, and at 10 s the hook was cut off.

## 0.2.6 — 2026-09-26

- **Tiling checks that Terminal really came to the front.** On current macOS, the app you were in can take the front back within a second, and then Terminal's windows can't be read or split. tabby now:
  - confirms Terminal's windows are on screen before touching anything, and asks for the front again if it's lost for a moment;
  - otherwise stops with "Terminal didn't stay in front", instead of skipping every session with a misleading note.
- The whole tile stays well inside the 10 s limit of `/tab tile`.
- **Bold text** copies each tab's actual text color, which Terminal keeps in its own color space, so bold is exactly as bright as normal text.

## 0.2.5 — 2026-09-26

- **Tiling from Tabby Island works again.** macOS tied the island's Accessibility and Automation permissions to the exact build that received them, and every rebuild changes an ad-hoc signature's hash. System Settings kept showing Tabby Island as allowed, but macOS silently refused it, so tabs were never split.
  - The island is now signed with a stable requirement (its bundle id), so permissions survive rebuilds.
  - "Allow Accessibility" clears the island's stale entries first, so macOS asks again and the new permission sticks.
- **Tiling never squeezes a tab again:**
  - tabby now waits until Terminal is really in front, which takes a moment when its windows are on another desktop, and until Accessibility sees the right window.
  - It counts a window's tabs directly and moves a session out of a tab group until it's alone.
  - Then only windows that are on screen are placed, never a background tab.
- **Without Accessibility, tiling still arranges every separate window.** Only background tabs stay put, with a note on what to allow. Before, two separate windows that happened to share a frame, both maximized for example, were mistaken for tabs and skipped, so nothing moved.
- **Bold text is readable in Terminal.app.** Terminal draws bold text in the profile's own bold color, which no escape code changes. A light profile such as Man Page, whose bold is black, made bold text vanish on a dark tabby background. tabby now sets each tab's bold color to its text color, and puts the profile's back when the session ends.

## 0.2.4 — 2026-09-26

- **Terminal.app windows and tabs finally show only the session name.** The 0.2.0 setting never took effect. Terminal reads its preferences only at launch, and rewrites them from memory, so they were lost.
  - Now each Claude tab switches, while its session runs, to a copy of its own profile named "<profile> · tabby". The copy has the same font and look, with the folder, process, arguments and size left out of the title.
  - The window reads `🟢 ✳ Stripe Webhook Retries`, not `wildcat — 🟢 ✳ Stripe Webhook Retries — caffeinate ◂ claude --dangerously-skip-permissions — 80×24`, and so does a tab in a tab group.
  - The tab goes back to its own profile when the session ends (not on `/clear`), or with `/tab off`.
  - The switch runs in the background. The first time a profile is used, Terminal opens and closes a window for a moment to import the copy, and focus goes straight back to your window.
  - `tabby terminal-titles off`, and uninstall, put every tab back and delete the copies. `tabby doctor` lists them.

## 0.2.3 — 2026-09-26

- **Tiling really separates tabs now.** In a macOS tab group each tab keeps its own window frame, and the window shows the selected tab's frame. Resizing a tab from outside only squeezed its terminal inside the shared window; that is the bug you saw.
  - Nothing is resized until every session has its own window. Each session's tab is brought forward and, if "Window › Move Tab to New Window" is enabled (it shares the window), it is moved out.
  - Detection no longer resizes anything, and only the sessions' own windows are ever touched.
  - Minimized session windows are restored and included.
  - Resizes go out in one batch.
- **Without Accessibility** (needed to split tabs), sessions that share a window as tabs are left untouched instead of half-moved, and tabby says what to enable.

## 0.2.2 — 2026-09-26

- **Contrast re-check, now including Claude Code's own UI.** Claude draws colored text (dim gray, suggestions, its orange, diff words) from its dark or light palette, designed for a black or white background.
  - The audit now scores every theme on how much of that contrast it keeps; 30 of 57 keep at least 80% (✓).
  - Tabby Dusk and Ember are slightly darker so they keep 84%, up from 78%.
  - Automatic theme variety now only picks Claude-friendly dark themes.
- **Mismatch warning:** picking a light tabby theme while Claude runs its dark theme (white text), or the reverse, warns in `/tab`, `tabby doctor` and the island's theme menu.
- **Status line:** the context meter's colors (accent, amber, red) now keep at least 3:1 contrast on every theme's background, including light ones.
- **Website:** theme cards show a "Claude ✓" badge.

## 0.2.1 — 2026-09-26

- **Tiling fixed:**
  - Tabs of one macOS tab group share a frame. tabby used to set every window's frame at once while tabs were still animating out, so macOS put them back and windows ended up half-tiled. Now tabby moves one window, sees which tabs move with it, pulls those out, waits until each has its own frame, then places every window.
  - Placement is verified with tolerance for Terminal's character-cell sizing and retried if macOS moves a window again.
  - Separate windows that merely share a frame are no longer mistaken for tabs.
  - Only one tile can run at a time.
- **Island:** "Allow Accessibility" now adds Tabby Island to the Accessibility list before opening the pane.

## 0.2.0 — 2026-09-25

- **Brand:** the tabby cat, whose three stripes are colored tabs. It appears in the logo, the app icon and the island.
- **Terms of use:** tabby does nothing until you accept them. `/tabby:setup` shows them and `/tabby:setup accept` finishes setup. The terms cover possible future sponsored messages in tabby's own UI (never in your conversations).
- **57 themes** (was 26), in six groups: Signature, Calm, Classic, Vivid, Light and High contrast. New: Ember, Mist, Catppuccin Macchiato, Tokyo Night Storm and Day, Rosé Pine Moon, Kanagawa Dragon and Lotus, Nightfox, Oxocarbon, Poimandres, Horizon, Iceberg (dark and light), Sonokai, Flexoki (dark and light), Selenized (dark, light and black), Gruvbox Material, Oceanic Next, Moonfly, Jellybeans, Synthwave '84, GitHub Light, One Light, Tomorrow, Ayu Light, Modus Vivendi and Modus Operandi.
- **Contrast guarantees**, enforced by tests and published in `docs/contrast.md`:
  - text is WCAG AA or better in every theme and at every tint;
  - cursors are darkened or lightened to at least 3:1;
  - island dots are at least 4:1 on black.
- **Animated tab titles:** a spinner while Claude works and a blinking bell when it needs you. On iTerm2 the tab color also pulses.
- **Terminal.app tab titles** show only the session name (`tabby terminal-titles on|off`).
- **`tabby tile [n]`** fills the screen with 2, 3, 4, 6 or 8 session windows, splitting tabs into windows where Accessibility allows. **`tabby next`** jumps to the next session that needs you. **`tabby focus <n>`** jumps to session n.
- **Tabby Island:**
  - three modes: Minimal, Standard and Detailed;
  - global shortcuts: ⌃⌥Space, ⌃⌥N, ⌃⌥1–9, ⌃⌥G and ⌃⌥M;
  - live "done" and "needs you" announcements, dot pops and a done sparkle;
  - grouped theme menus, a tile button and the app icon;
  - uses 4.5× less CPU.
- **Stable launcher** (`~/.claude/tabby/bin/tabby.mjs`), so the status line, shell flags, `/tab` and the island survive plugin updates and npx installs.
- **Sessions opened before install** can turn tabby on with `/reload-plugins`, and keep their Claude-written titles.

## 0.1.x — 2026-09-25

- First release:
  - Claude Code plugin hooks with AI tab names (Claude Haiku), OKLCH background tints, status markers and `/tab`;
  - launch flags, the status line and `tabby ls`;
  - Tabby Island.
