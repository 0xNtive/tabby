// Window management for Claude sessions: tile their terminal windows into a grid (pulling
// tabs out into their own windows first) on the screens you picked, and jump to the next session
// that needs you.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { paths, appEnv, readJson, writeJson, isAlive, readConfig, writeConfig, readSession, patchSession, liveSessions, rememberProjectColor, plain } from './state.js';
import { focusTab } from './term.js';
import { mergedSessions, sessionTitle } from './sessions.js';
import { targetOf, withLook, applySession } from './apply.js';
import { spreadLooks } from './assign.js';
import { listScreens, chooseScreens, layout, grid, cells, fullScreenOn, parseSelection, describe } from './screens.js';

export { grid, cells };

const osa = (script, args = [], lang) =>
  spawnSync('osascript', [...(lang ? ['-l', lang] : []), '-e', script, ...args], { encoding: 'utf8', timeout: 15_000, env: appEnv() });

// When the displays can't be read: a typical laptop screen.
const FALLBACK_SCREEN = { name: 'Display', key: 'fallback', current: true, primary: true, full: { x: 0, y: 0, w: 1440, h: 900 }, frame: { x: 0, y: 25, w: 1440, h: 875 } };

const APPS = { 'apple-terminal': 'Terminal', iterm2: 'iTerm2' };

// Every tab of a terminal app: tty → { id, bounds, index, minimized }. On current macOS each
// Terminal.app tab is its own window inside a native tab group, and the group shares one frame.
// Terminal keeps the "terminate running processes?" sheet in its window list once a window has
// been closed that way (seen on macOS 27). It has no id, bounds or tabs, and asking fails, so each
// window is asked inside its own `try`, or that one hides all the others.
// `.error` on the result: why Terminal couldn't be asked at all.
function windowsByTty(app) {
  const script =
    app === 'iTerm2'
      ? `tell application "iTerm2"
  set out to ""
  repeat with w in windows
    set b to bounds of w
    repeat with t in tabs of w
      repeat with s in sessions of t
        set out to out & (id of w) & (ASCII character 9) & (tty of s) & (ASCII character 9) & (item 1 of b) & "," & (item 2 of b) & "," & (item 3 of b) & "," & (item 4 of b) & (ASCII character 9) & (index of w) & (ASCII character 9) & "false" & linefeed
      end repeat
    end repeat
  end repeat
  return out
end tell`
      : `tell application "Terminal"
  set out to ""
  repeat with w in windows
    try
      set b to bounds of w
      repeat with t in tabs of w
        set out to out & (id of w) & (ASCII character 9) & (tty of t) & (ASCII character 9) & (item 1 of b) & "," & (item 2 of b) & "," & (item 3 of b) & "," & (item 4 of b) & (ASCII character 9) & (index of w) & (ASCII character 9) & (miniaturized of w) & linefeed
      end repeat
    end try
  end repeat
  return out
end tell`;
  const asked = osa(script);
  const map = new Map();
  for (const line of (asked.stdout || '').split('\n')) {
    const [id, tty, bounds, index, minimized] = line.split('\t');
    if (id && tty) map.set(tty.trim(), { id: Number(id), bounds: (bounds || '').trim(), index: Number(index) || 0, minimized: (minimized || '').trim() === 'true' });
  }
  if (asked.status !== 0) map.error = (asked.stderr || '').trim() || 'it did not answer';
  return map;
}

// Bring Terminal forward and wait until it is: when its windows are on another desktop (Space)
// macOS slides over first, and until then nothing about its windows can be trusted.
// The ids come in two groups split by "--": windows to raise first (they're on another desktop:
// when Terminal comes forward, macOS switches to the desktop of its front window, so a hidden
// one is made the front window), then every window to take out of the Dock.
const ACTIVATE = `on run argv
  tell application "Terminal"
    set raising to true
    repeat with i in argv
      if (i as text) is "--" then
        set raising to false
      else
        if miniaturized of window id (i as integer) then set miniaturized of window id (i as integer) to false
        if raising then set index of window id (i as integer) to 1
      end if
    end repeat
    activate
  end tell
  repeat 40 times
    tell application "Terminal" to if frontmost then return "ok"
    delay 0.05
  end repeat
  return "timeout"
end run`;

// One step for one session's window, with Accessibility (System Events): bring it forward, wait
// until macOS has switched to its desktop, then take it out of full screen ("unfull"), or move its
// tab out of a tab group ("moved"), or report "alone". The caller repeats until "alone".
// Accessibility only lists windows on the current desktop, and in full screen also a title-bar
// strip, so the window is found by its title or frame rather than assumed to be window 1.
const SPLIT = `on run argv
  set wid to (item 1 of argv) as integer
  tell application "Terminal"
    if miniaturized of window id wid then set miniaturized of window id wid to false
    set index of window id wid to 1
    activate
  end tell
  set i to 0
  repeat with k from 1 to 50
    tell application "Terminal" to set isFront to frontmost and (index of window id wid) is 1
    if isFront then
      set i to my axWindow(wid)
      if i > 0 then exit repeat
    else if k mod 10 is 0 then
      -- another app took the front back: ask again now and then
      tell application "Terminal" to activate
    end if
    delay 0.05
  end repeat
  if i is 0 then return "notready"
  tell application "System Events" to tell process "Terminal"
    set isFull to false
    try
      set isFull to value of attribute "AXFullScreen" of window i
    end try
    if isFull then
      set value of attribute "AXFullScreen" of window i to false
      return "unfull"
    end if
    set n to 0
    try
      set n to count radio buttons of tab group 1 of window i
    end try
    if n < 2 then return "alone"
    set mi to menu item "Move Tab to New Window" of menu "Window" of menu bar 1
    repeat 20 times
      if enabled of mi then
        click mi
        return "moved"
      end if
      delay 0.05
    end repeat
  end tell
  return "stuck"
end run

on axWindow(wid)
  tell application "Terminal"
    set b to bounds of window id wid
    set nm to name of window id wid
  end tell
  tell application "System Events" to tell process "Terminal"
    repeat with i from 1 to count windows
      try
        set w to window i
        if subrole of w is "AXStandardWindow" then
          if name of w is nm then return i
          set p to position of w
          set z to size of w
          if my near(item 1 of p, item 1 of b) and my near(item 2 of p, item 2 of b) and my near((item 1 of p) + (item 1 of z), item 3 of b) then return i
        end if
      end try
    end repeat
  end tell
  return 0
end axWindow

on near(a, b)
  return (a - b) ≥ -2 and (a - b) ≤ 2
end near`;

const PROBE_AX = 'tell application "System Events" to tell process "Terminal" to get enabled of menu item "Move Tab to New Window" of menu "Window" of menu bar 1';
const axDenied = (stderr) => /assistive|not allowed|1719|25211|1743|not authorized/i.test(stderr || '');
// Who needs the permission: the island runs tabby itself, otherwise it's the terminal app.
const axApp = () => (process.env.TABBY_SOURCE === 'island' ? 'Tabby Island' : 'your terminal app');

// Window ids on screen right now. A background tab of a tab group is not on screen (nor is a window
// on another desktop), and needs no permission to ask.
function onScreen() {
  const js = `ObjC.import('CoreGraphics');
const a = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements, 0))) || [];
JSON.stringify(a.filter((w) => w.kCGWindowLayer === 0).map((w) => w.kCGWindowNumber));`;
  try {
    return new Set(JSON.parse(osa(js, [], 'JavaScript').stdout));
  } catch {
    return null;
  }
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const nums = (bounds) => String(bounds || '').split(',').map(Number);

// Terminal sizes windows in whole character cells, so a window can come out a little smaller
// than asked; its top-left corner lands exactly.
export function landed(bounds, rect) {
  const b = nums(bounds);
  if (b.length !== 4 || b.some(Number.isNaN)) return false;
  return Math.abs(b[0] - rect[0]) <= 4 && Math.abs(b[1] - rect[1]) <= 4 && Math.abs(b[2] - rect[2]) <= 32 && Math.abs(b[3] - rect[3]) <= 32;
}

// One AppleScript call for many windows: [{ id, rect }].
function setBoundsAll(app, moves) {
  if (!moves.length) return;
  const lines = moves.map(({ id, rect }) => `  if miniaturized of window id ${id} then set miniaturized of window id ${id} to false\n  set bounds of window id ${id} to {${rect.join(', ')}}`);
  osa(`tell application "${app}"\n${lines.join('\n')}\nend tell`);
}

// Which session windows can be placed. Terminal.app: tabs of one macOS tab group share a frame,
// and resizing a background tab only squeezes its terminal inside the group. So Terminal comes
// forward first, and with Accessibility every session's tab is moved into its own window. Then
// only windows actually on screen are placed: never a background tab. Without Accessibility a
// tab group still moves as one unit through its front tab.
// `screens`: every connected display (a full-screen window on any of them stays put), or one
// legacy { screenW, screenH } frame.
export function placeable(app, present, byTty, visible, screens) {
  const units = [];
  const skipped = [];
  const isFull = (bounds) => (Array.isArray(screens) ? fullScreenOn(bounds, screens) : fullScreen(bounds, screens));
  for (const tty of present) {
    const w = byTty.get(tty);
    if (!w || units.some((u) => u.id === w.id)) continue;
    if (app === 'Terminal' && ((visible && !visible.has(w.id)) || isFull(w.bounds))) skipped.push(tty);
    else units.push({ id: w.id, tty, bounds: w.bounds });
  }
  return { units, skipped };
}

// A window as wide as the display that reaches its bottom edge: full screen (below the menu bar,
// or the camera notch). Resizing it would only shrink it inside its own desktop.
export function fullScreen(bounds, screen) {
  const [l, t, r, b] = String(bounds || '').split(',').map(Number);
  return !!screen?.screenW && l <= 0 && r >= screen.screenW && b >= screen.screenH && t <= 40;
}

// Why no session's window turned up: not there, or the terminal app couldn't be asked.
function cannotFind(app, byTty) {
  if (!byTty.error) return 'Could not find the terminal windows of your sessions.';
  if (axDenied(byTty.error)) return `tabby isn't allowed to ask ${app} about its windows: allow ${axApp()} to control ${app} under System Settings › Privacy & Security › Automation, then tile again.`;
  return `Could not ask ${app} about its windows: ${plain(byTty.error)}`;
}

// Arrange the windows showing these ttys (in order) into max(n, windows) cells spread over
// `screens` (the chosen ones; `all` is every connected display, for spotting full screen).
export function tileTtys(app, ttys, n, { dryRun = false, screens = [FALLBACK_SCREEN], all = screens } = {}) {
  let byTty = windowsByTty(app);
  const present = ttys.filter((tty) => byTty.has(tty));
  if (!present.length) return { placed: 0, lines: [cannotFind(app, byTty)] };
  const notes = [];
  let visible = null;

  let canSplit = true;
  if (app === 'Terminal' && !dryRun) {
    // 1. Split tab groups (with Accessibility), one session at a time.
    canSplit = !process.env.TABBY_TILE_NO_AX; // env: test the no-Accessibility path
    if (canSplit) {
      const probe = osa(PROBE_AX);
      if (probe.status !== 0) {
        canSplit = false;
        if (axDenied(probe.stderr)) notes.push(`Tabs can only be split into windows with Accessibility: allow ${axApp()} under System Settings › Privacy & Security › Accessibility, then tile again.`);
      }
    }
    // Terminal must be in front, on its own desktop, for any of this: its windows' state can only
    // be read there. macOS may hand the front back to the app you were in, so check it held.
    const ids = [...new Set(present.map((tty) => String(byTty.get(tty).id)))];
    progress('Bringing up Terminal', 0.08);
    const inFront = () => {
      // Bounded (~6 s): `/tab tile` runs inside a Claude hook.
      for (let attempt = 0; attempt < 2; attempt++) {
        const shown = onScreen();
        const hidden = shown ? ids.filter((id) => !shown.has(Number(id))) : [];
        if (osa(ACTIVATE, [...hidden, '--', ...ids]).stdout.trim() === 'ok') {
          for (let i = 0; i < 8; i++) {
            const v = onScreen();
            if (v && ids.some((id) => v.has(Number(id)))) return true;
            sleep(150);
          }
        }
      }
      return false;
    };
    if (!inFront()) return { placed: 0, lines: ["Nothing was moved: Terminal didn't stay in front (another app took it back). Tile again, and leave Terminal in front for a few seconds."] };
    if (canSplit) {
      let stuck = 0;
      let lost = false;
      // Each window's share of the ring, 10 % to 70 %.
      const share = (k, done) => 0.1 + (0.6 * (k + done)) / present.length;
      for (const [k, tty] of present.entries()) {
        progress('Checking windows', share(k, 0), k + 1, present.length);
        for (let step = 0; step < 10; step++) {
          const w = windowsByTty(app).get(tty);
          if (!w) break;
          const r = osa(SPLIT, [String(w.id)]);
          if (r.status !== 0) {
            if (axDenied(r.stderr)) notes.push(`Accessibility was turned off while tiling; allow ${axApp()} again and tile again.`);
            lost = true;
            break;
          }
          const res = r.stdout.trim();
          if (res === 'unfull') {
            progress('Leaving full screen', share(k, 0.5), k + 1, present.length);
            sleep(1300); // it slides back to its desktop
            continue;
          }
          if (res === 'moved') {
            progress('Splitting tabs', share(k, 0.5), k + 1, present.length);
            sleep(600); // the tab animates into its new window
            continue;
          }
          if (res !== 'alone') stuck++;
          if (res === 'notready') lost = true; // Terminal lost the front: checked again below
          break;
        }
        if (lost) break;
      }
      if (stuck) notes.push(`${stuck} session${stuck === 1 ? '' : 's'} could not be taken out of full screen or ${stuck === 1 ? 'its' : 'their'} tab group.`);
    }
    // 2. Let the last window finish animating, then see what's really on screen.
    if (!inFront()) return { placed: 0, lines: [...notes, "Nothing was moved: Terminal didn't stay in front (another app took it back). Tile again, and leave Terminal in front for a few seconds."] };
    for (let i = 0; i < 8; i++) {
      sleep(150);
      byTty = windowsByTty(app);
      visible = onScreen();
      if (visible && present.every((tty) => visible.has(byTty.get(tty)?.id))) break;
    }
  }

  const { units, skipped } = placeable(app, present, byTty, visible, all);
  if (skipped.length) {
    const one = skipped.length === 1;
    // Said precisely: the island treats a line that asks to allow Accessibility as a missing
    // permission, so this one only mentions it when that is the reason.
    notes.push(canSplit
      ? `${skipped.length} session${one ? ' was' : 's were'} left in place: on another desktop, or in full screen. Switch to that desktop (or take the window out of full screen) and tile again.`
      : `${skipped.length} session${one ? ' was' : 's were'} left in place: in full screen, a tab in another window, or on another desktop. Allow ${axApp()} under System Settings › Privacy & Security › Accessibility and tabby takes windows out of full screen and splits tabs.`);
  }
  if (!units.length) return { placed: 0, lines: notes };

  const count = Math.max(n || 0, units.length);
  const cellsOn = layout(count, screens);
  const rects = cellsOn.map((c) => c.rect);
  const gridName = gridSummary(cellsOn, screens);
  if (dryRun) {
    return { placed: 0, grid: gridName, cells: units.map((u, i) => ({ tty: u.tty, rect: rects[i] })), lines: [`Would tile ${units.length} window${units.length === 1 ? '' : 's'} in ${gridName} (tabs are split into windows first):`, ...units.map((u, i) => `  ${app} window ${u.id} (${u.tty}, now ${u.bounds}) → {${rects[i].join(', ')}} on ${cellsOn[i].screen.name || 'the screen'}`), ...notes] };
  }

  // 3. Place, then verify and retry the ones macOS moved again.
  progress(`Placing ${units.length} window${units.length === 1 ? '' : 's'}`, 0.75);
  for (let attempt = 0; attempt < 4; attempt++) {
    byTty = windowsByTty(app);
    const off = units.map((u, i) => ({ u, i })).filter(({ u, i }) => !landed(byTty.get(u.tty)?.bounds, rects[i]));
    if (!off.length) break;
    setBoundsAll(app, off.map(({ u, i }) => ({ id: byTty.get(u.tty)?.id ?? u.id, rect: rects[i] })));
    sleep(250);
  }
  // 4. Terminal rounds a window to whole rows and columns, now and then up: a window that comes
  // out past its cell's bottom or right edge overlaps the next one. Ask for a little less, until
  // it fits (each window keeps its own shrunken request between passes).
  const asked = rects.map((r) => [...r]);
  for (let attempt = 0; attempt < 3; attempt++) {
    byTty = windowsByTty(app);
    const tall = [];
    units.forEach((u, i) => {
      const b = nums(byTty.get(u.tty)?.bounds);
      if (b.length !== 4 || b.some(Number.isNaN)) return;
      const overRight = b[2] - rects[i][2], overBottom = b[3] - rects[i][3];
      if (overRight <= 1 && overBottom <= 1) return;
      if (overRight > 1) asked[i][2] -= overRight + 1;
      if (overBottom > 1) asked[i][3] -= overBottom + 1;
      tall.push({ id: byTty.get(u.tty)?.id ?? u.id, rect: asked[i] });
    });
    if (!tall.length) break;
    setBoundsAll(app, tall);
    sleep(250);
  }
  byTty = windowsByTty(app);
  const good = units.filter((u, i) => landed(byTty.get(u.tty)?.bounds, rects[i]));
  const front = good
    .slice()
    .reverse()
    .map((u) => (app === 'Terminal' ? `  set index of window id ${byTty.get(u.tty).id} to 1` : `  select window id ${byTty.get(u.tty).id}`));
  if (front.length) osa(`tell application "${app}"\n${front.join('\n')}\n  activate\nend tell`);
  if (good.length < units.length) notes.push(`${units.length - good.length} window${units.length - good.length === 1 ? '' : 's'} did not take the new size (full screen, or snapped by macOS?).`);
  // Where each session landed, for picking colors that set neighbors apart.
  const placedCells = units.map((u, i) => ({ tty: u.tty, rect: rects[i] })).filter((c, i) => good.includes(units[i]));
  return { placed: good.length, grid: gridName, lines: notes, cells: placedCells };
}

// "a 2×2 grid" on one screen; "2×2 on 27-inch Display and 1×2 on Built-in Retina Display" on several.
export function gridSummary(cellsOn, screens) {
  const parts = screens
    .map((screen) => {
      const k = cellsOn.filter((c) => c.screen === screen).length;
      if (!k) return null;
      const [cols, rows] = grid(k, screen.frame.w / screen.frame.h);
      return { name: screen.name || 'a screen', text: `${cols}×${rows}` };
    })
    .filter(Boolean);
  if (parts.length <= 1) return `a ${parts[0]?.text || '1×1'} grid`;
  return parts.map((p) => `${p.text} on ${p.name}`).join(' and ');
}

// Only one tile at a time (a double-pressed ⌃⌥G would otherwise fight itself). While it runs, the
// lock file also says how far along it is: { pid, at, text, step, of }. Tabby Island reads it to
// show progress, whoever started the tile (its button, ⌃⌥G or /tab tile).
const lockFile = () => path.join(paths.root, 'tile.lock');
let lock = null;

function readLock() {
  try {
    const raw = fs.readFileSync(lockFile(), 'utf8');
    if (raw.trim().startsWith('{')) return JSON.parse(raw);
    const [pid, at] = raw.split(' ').map(Number); // before 0.4.2
    return { pid, at };
  } catch {
    return null;
  }
}

// ("Splitting tabs", 0.4, 2, 4) → the island shows "Splitting tabs · 2 of 4", its ring 40 % round.
export function progress(text, fraction, step, of) {
  if (!lock) return;
  lock = { ...lock, text, fraction: Math.max(lock.fraction || 0, Math.min(1, fraction || 0)), step: step ?? null, of: of ?? null };
  try {
    fs.writeFileSync(lockFile(), JSON.stringify(lock), { mode: 0o600 });
  } catch {}
}

function withTileLock(fn) {
  const held = readLock();
  if (held && isAlive(held.pid) && Date.now() - held.at < 60_000) return 'Already tiling, one moment.';
  fs.mkdirSync(paths.root, { recursive: true });
  lock = { pid: process.pid, at: Date.now() };
  progress('Getting ready', 0.03);
  try {
    return fn();
  } finally {
    lock = null;
    try { fs.unlinkSync(lockFile()); } catch {}
  }
}

// Working, or waiting on you: what "only active" tiles.
export const ACTIVE = new Set(['busy', 'waiting']);
export const isActive = (s) => ACTIVE.has(s.status);

// Sessions from `--only`: numbers as `tabby ls` lists them, session ids (or their start), ttys,
// or any part of a title or project, comma-separated. Returns { picked, missing }.
export function pickSessions(list, spec) {
  const picked = [];
  const missing = [];
  for (const raw of String(spec || '').split(',').map((t) => t.trim()).filter(Boolean)) {
    const n = Number(raw);
    const q = raw.toLowerCase();
    const hit =
      Number.isInteger(n) && n >= 1 && n <= list.length && !raw.startsWith('0')
        ? list[n - 1]
        : list.find((s) => s.sessionId === raw) ||
          (raw.length >= 6 && list.find((s) => s.sessionId?.startsWith(raw))) ||
          list.find((s) => s.tty && (s.tty === raw || s.tty === `/dev/${raw}`)) ||
          list.find((s) => (sessionTitle(s) || '').toLowerCase() === q) ||
          list.find((s) => (sessionTitle(s) || '').toLowerCase().includes(q)) ||
          list.find((s) => (s.project || '').toLowerCase().includes(q));
    if (!hit) missing.push(raw);
    else if (!picked.includes(hit)) picked.push(hit);
  }
  return { picked, missing };
}

// The screens for this tile: `--screens` for this run, else the tileScreens setting.
export function screensFor(override, cfg = readConfig()) {
  const connected = listScreens();
  if (!connected.length) return { chosen: [FALLBACK_SCREEN], all: [FALLBACK_SCREEN], note: null };
  let pref = cfg.tileScreens ?? 'current';
  if (typeof override === 'string') {
    const parsed = parseSelection(override, connected);
    if (parsed.error) return { error: parsed.error };
    pref = parsed.value;
  }
  const { screens, note } = chooseScreens(connected, pref);
  return { chosen: screens, all: connected, note };
}

// opts: dryRun · ttys (Terminal ttys, as given) · active / all / only (which sessions; with none
// of them, the tileScope setting: "all" or "active") · screens (this run only, see screens.js).
export function tile(n, { dryRun = false, ttys, active = false, all = false, only, screens } = {}) {
  return withTileLock(() => {
    const cfg = readConfig();
    const notes = [];
    let sessions;
    if (ttys) {
      sessions = ttys.map((tty) => ({ tty, term: 'apple-terminal' }));
    } else {
      const listed = mergedSessions({ withTitles: false, withContext: false });
      const scope = only ? 'only' : active ? 'active' : all ? 'all' : cfg.tileScope === 'active' ? 'active' : 'all';
      let pool = listed;
      if (scope === 'only') {
        const { picked, missing } = pickSessions(listed, only);
        if (missing.length) notes.push(`No session matches ${missing.map((m) => `"${m}"`).join(', ')} (tabby ls lists them).`);
        pool = picked;
      } else if (scope === 'active') {
        pool = listed.filter(isActive);
        if (!pool.length) return 'No active sessions to tile: none is working or waiting on you.';
      }
      const elsewhere = pool.filter((s) => s.tty && !APPS[s.term]).length;
      if (elsewhere) notes.push(`${elsewhere} session${elsewhere === 1 ? ' runs' : 's run'} outside Terminal.app and iTerm2 and stay${elsewhere === 1 ? 's' : ''} where ${elsewhere === 1 ? 'it is' : 'they are'}.`);
      sessions = pool.filter((s) => s.tty && APPS[s.term]).sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0));
    }
    if (!sessions.length) return ['No Claude sessions in Terminal.app or iTerm2 to tile.', ...notes].join('\n');
    const where = screensFor(screens, cfg);
    if (where.error) return where.error;
    if (where.note) notes.push(where.note);
    const want = n && !ttys && !only ? sessions.slice(-n) : sessions; // with a limit, keep the most recent sessions
    const out = [];
    let placed = 0;
    let gridName = '';
    const landedCells = [];
    for (const app of new Set(want.map((s) => APPS[s.term]))) {
      const res = tileTtys(app, want.filter((s) => APPS[s.term] === app).map((s) => s.tty), n, { dryRun, screens: where.chosen, all: where.all });
      placed += res.placed;
      gridName = res.grid || gridName;
      out.push(...res.lines);
      landedCells.push(...(res.cells || []));
    }
    const recolor = cfg.tileRecolor !== false && !ttys;
    const looks = recolor ? spreadAcross(landedCells, want, cfg, { dryRun }) : [];
    if (dryRun) return [...out, ...(looks.length ? [`Colors: ${looks.map((l) => `${l.title} → ${l.accentKey}${cfg.auto === 'themes' ? ` (${l.theme})` : ''}`).join(', ')}`] : []), ...notes].join('\n');
    const colored = looks.length ? `, ${placed === 1 ? 'in a fresh color' : 'each in its own color'}` : '';
    return [placed ? `Tiled ${placed} session${placed === 1 ? '' : 's'} in ${gridName}${colored}.` : 'Nothing was tiled.', ...out, ...notes].join('\n');
  });
}

// Fresh colors for the windows just tiled, picked as a set so the ones side by side stand apart
// (see spreadLooks). Hand-picked colors stay. Returns what changed: [{ sessionId, title, theme, accentKey }].
function spreadAcross(cellsPlaced, sessions, cfg, { dryRun = false } = {}) {
  const items = cellsPlaced
    .map(({ tty, rect }) => {
      const s = sessions.find((x) => x.tty === tty);
      const rec = s?.sessionId && readSession(s.sessionId);
      return rec && !rec.disabled ? { rec, rect, title: plain(sessionTitle(s)) } : null;
    })
    .filter(Boolean);
  if (!items.length) return [];
  const ids = new Set(items.map((it) => it.rec.sessionId));
  const looks = spreadLooks(items, cfg, liveSessions().filter((s) => !ids.has(s.sessionId)));
  if (!dryRun && looks.length) progress('Picking colors', 0.92);
  return looks.map((look) => {
    const item = items.find((it) => it.rec.sessionId === look.sessionId);
    if (!dryRun) {
      // Only the look: a hook may have just written this session's status or title.
      const { theme, accentKey, accent, bg, fg, cursor, dot, marker } = withLook({ ...item.rec, theme: look.theme, accentKey: look.accentKey }, cfg);
      const next = patchSession(look.sessionId, { theme, accentKey, accent, bg, fg, cursor, dot, marker });
      applySession(next, cfg, { colors: true, title: true });
      rememberProjectColor(next.cwd, next.theme, next.accentKey);
    }
    return { ...look, title: item.title };
  });
}

// `tabby tile screens`: the displays, numbered, and which ones tiling uses. With an argument
// ("all", "current", or numbers / names, comma-separated), saves it as tileScreens.
export function screensCommand(arg) {
  const connected = listScreens();
  if (!connected.length) return 'Could not read the displays (macOS only).';
  if (arg) {
    const parsed = parseSelection(arg, connected);
    if (parsed.error) return parsed.error;
    writeConfig({ tileScreens: parsed.value });
  }
  const pref = readConfig().tileScreens ?? 'current';
  const { screens: used, note } = chooseScreens(connected, pref);
  const mode = pref === 'all' ? 'every screen' : Array.isArray(pref) ? 'the screens ticked below' : "the screen you're on";
  return [
    ...connected.map((s, i) => `  ${used.includes(s) ? '✓' : ' '} ${i + 1}  ${describe(s)}`),
    '',
    `Tiling and new sessions use ${mode}.${note ? ` ${note}` : ''}`,
    'Change it: tabby tile screens 2 · tabby tile screens 1,2 · tabby tile screens all · tabby tile screens current',
  ].join('\n');
}

// Cycle through sessions that want you: waiting first, then "your turn" (most recent first).
export function next() {
  const all = mergedSessions({ withTitles: true, withContext: false }).filter((s) => s.tty);
  const waiting = all.filter((s) => s.status === 'waiting').sort((a, b) => (a.statusAt || 0) - (b.statusAt || 0));
  const idle = all.filter((s) => s.status === 'idle' || s.status === 'error').sort((a, b) => (b.statusAt || 0) - (a.statusAt || 0));
  const queue = [...waiting, ...idle];
  if (!queue.length) return all.length ? 'Every session is working. Nothing needs you right now.' : 'No Claude sessions running.';
  const file = path.join(paths.root, 'focus.json');
  const last = readJson(file, {})?.sessionId;
  const i = queue.findIndex((s) => s.sessionId === last);
  const pick = queue[(i + 1) % queue.length];
  writeJson(file, { sessionId: pick.sessionId, at: Date.now() });
  const ok = focusTab(targetOf(pick));
  // A name from Claude's registry or a terminal's title, printed: nothing a terminal acts on.
  const title = plain(sessionTitle(pick)).trim() || 'Claude';
  return ok ? `→ ${title} (${pick.status === 'waiting' ? 'needs you' : 'your turn'})` : `Could not focus ${title} from here.`;
}
