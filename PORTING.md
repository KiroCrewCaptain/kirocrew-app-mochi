# Porting notes: built-in → external app

This repository was ported from Kiro Crew's built-in Mochi at KiroCrew `main`
`5ec3b81677`. The last commits touching the app there are `9591e0c21b`
(backend), `46e373f1a1` (the page and its shared modules) and `433d99bf2f`
(desktop shell code):

- the backend, `src/kiro_crew/apps/builtins/mochi/` (`app.json`, `hooks.py` and
  the twenty modules beside it, `backend/routes.py`, `mcp_server.py`, `agents/`
  with its two agent specs, the behaviour prompts and the six skills);
- the dashboard page, `website/src/apps/mochi/MochiPage.tsx` and the modules it
  imports (`api.ts`, `dashboardData.ts`, `i18nKeys.ts`, `mochiHelpers.ts`,
  `builtinPacks.ts` with its animation assets, and six modules of `src/shared/`),
  and its store art, `website/public/app-assets/mochi/`;
- the groups of the `apps.mochi.*` strings of `website/src/i18n/locales/*.json`
  the page names, and the listing copy of `apps.mochi.manifest`;
- the tests: the built-in's own `tests/test_*.py`, Kiro Crew's
  `test/test_mochi_*.py`, and the page's tests (`website/src/test/MochiPageCoverage.test.tsx`
  and the page-module tests under `website/src/apps/mochi/`).

The five desktop windows were ported later: Avatars from KiroCrew `main`
`6dade6eab6`, Settings from `f601d253b6`, the pet from `f2ecca8b7d`, the chat
panel from `8886210df0` and the snip window from `d4a3f301a3` (see the section of
each below). They are built, but nothing opens them yet. Kiro Crew keeps serving its
own (`website/src/apps/mochi/`) and the desktop shell code that draws them
(`website/electron/mochi/`); see "The desktop windows" below.

Paths below refer to that commit. Every Kiro Crew service the built-in took by
private name is reached through a public App Kit seam since 0.1.2 ("Host seams"
below); one the app still lacked would be closed by a Kiro Crew change (a
generic, app-agnostic App Kit seam), not by a change here.

## What carried over unchanged

- `app.json` `name` (`mochi`), `author`, `permissions` (the API grant, storage,
  the fifteen events, cron, spawn, `mcpInventory` and the three `desktopCapabilities`),
  `platform` (including `requiresDesktopApp`), `defaultEnabled: false`, `tags`,
  `agents`, `skills` and every display field (`displayName`, `description`,
  `highlights`, `useCases`, `configuration`). `tests/test_manifest_contract.py`
  compares them with the built-in's manifest (`tests/fixtures/builtin-app.json`),
  because adoption refuses a manifest that widens a grant or forces the app off.
  No grant beyond the built-in's is added. `mcpInventory` (App Kit level 25, the
  MCP server and tool names and a probe of a server the person turned on) is
  declared by the built-in too, so adoption sees no widening; Settings > MCP and
  the reach policy read it through `ctx.mcp_inventory` (0.1.2). The `version` was
  the built-in's `0.1.0` at the port; this repository released `0.1.1` once its
  MCP launch named the record's data home (#2), and `0.1.2` once every host name
  it reached became a public seam (App Kit level 28, "Host seams" below).
- The owner loop and every module it drives, file for file at the same paths
  (`hooks.py`, the behaviour queue and its poller, the watch list, pinned files,
  stats, idle and presence, the notification gate, the pet state machine, the
  appearance store, the PetDex importer, the redactor, the soul loader and the
  MCP reach policy), with their imports changed. The data location is the same:
  the gateway hands an app's hooks `ctx.data_dir = <data home>/apps/mochi/data`,
  the directory the built-in's hooks were handed, so the queue, the watch list,
  the pins, the stats, the settings, the imported packs and the colour map are
  read as they are. Nothing of the built-in lived beside `app.json`.
- Every route's method, path, validation, status codes, error `code`s and
  response shape, the built-in's own enabled check and 503 `runtime_not_started`,
  and the owner-only rule for every write (`tests/test_routes_table.py` pins the
  table, method for method and in order, and the two routes added after it for the
  Settings window). The handler bodies are the built-in's.
- The two agents (`mochi`, `mochi-bg`) and the six skills, byte for byte, so the
  materialized agents are the ones a user already has, and the MCP reach policy
  the owner loop writes to `data/agent_mcp_policy.json` is read by the same
  agent materializer.
- The MCP server's name (`mochi`, so its tools stay `@mochi:mochi/...`), its
  eight tools and their schemas, the data files it reads and writes, and one
  audit row per call. Since 0.1.2 the server is the backend SDK's
  `serve_mcp_tools`, so the row names the app (`app:mochi`) where the built-in's
  named a gateway server (`mcp_mochi`).
- The page, `MochiPage.tsx` and its modules, with the import paths below changed.
- The events the owner loop publishes, through `ctx.events`, under the same names.

## What changed, and why

| Built-in | Here | Why |
|---|---|---|
| `"backend": {"routes": "backend.routes:register_routes", "hooks": {"on_startup": "hooks:on_startup", ...}}` (`app.json`) | `"backend": {"hooks": {"routes": "backend.routes:register_routes", "on_startup": "backend.lifecycle:on_startup", "on_shutdown": "backend.lifecycle:on_shutdown"}}` | Top-level `backend.routes` is read only by the built-in boot loop. An external app's routes go through the gateway's `RouteRegistry`, which also serves them only while the app is enabled. |
| The lifecycle hooks in `hooks.py`, which also holds the runtime (`_runtime`) the routes read | `backend/lifecycle.py`, a two-function entry that calls `hooks.on_startup` / `hooks.on_shutdown` | The gateway loads each hook entry by executing its file into a FRESH module, so a hook entry cannot hold state the routes read. `hooks.py` is named by no entry, so the lifecycle entry and the routes share one copy of it (`tests/test_hook_loading.py`, through the gateway's own loader and dispatcher). |
| `register_routes(app)` adding aiohttp routes under `/api/apps/mochi` (`backend/routes.py:1047-1096`) | `register_routes(ctx)` returning `Route(method, path, handler)` records relative to that base | The registry's structural route records. Each handler is the built-in's, wrapped to take the registry's `(request, ctx)`. |
| `require_owner_dashboard_request(request, "mochi.<op>")` from `kiro_crew.dashboard.handlers._shared` (`backend/routes.py:93`, `:161`) | `ctx.require_owner(request, "<op>")` (`_host.require_owner`) | The host's public owner gate: the same rule, the same 403 `owner_only`, and the same audit operation `mochi.<op>` (the host prefixes the app's name). An app token still passes as it did. A gateway without the seam refuses every write. A reset asks with `host_only=True` from App Kit level 115 on, so it is the machine owner's alone. |
| The settings, pack and PetDex routes answered while the app was off (`backend/routes.py:1077-1085`) | the registry serves no route while the app is off (404) | The registry deregisters an app's routes on disable. Nothing reads them while Mochi is off: the desktop shell closes every Mochi window and reads `/settings` only while Mochi is on, and the dashboard does not mount a disabled app's page (next row). |
| The page's own landing while Mochi is off ("Mochi is sleeping", with an **Enable Mochi** button) | the dashboard's card for a disabled installed app ("Enable this app from Apps to use it", with an **Apps** button) | The dashboard mounts an installed app's page only while the app is on (`AppHost`), as for every former built-in it adopted. The page's own landing is still here and shows while Mochi is starting. |
| `"mcpServers": {"mochi": {"command": "kirocrew", "args": ["app", "mcp", "mochi"]}}` | `"command": "python3", "args": ["backend/mcp_launch.py"]` | The gateway resolves a bare `python3` to its own interpreter and a `.py` operand inside the app to its absolute path. The launcher registers the app root as a package under a private name (and drops its own directory from `sys.path` first) so the server's relative imports resolve. This is the only shape adoption carries a stdio server in, within the wheel copy's declaration (same name, no env, no auto-approve, not disabled). |
| The built-in's launch pinned `KIROCREW_HOME` (and `PYTHONPATH`) in the server's environment | `backend/mcp_launch.py` sets `KIROCREW_HOME` to the data home its installed record is in, unless the host passed one | An installed app's launch carries no env, and an MCP host may start the server without the gateway's environment. The server's data directory, its audit of every tool call and its sensitive-path rules resolve the data home through the host's modules, so on a non-default data home they would otherwise all name the default one (`tests/test_mcp_launch.py`). |
| The server as Kiro Crew's own code, launched with the session's identity element and its managed tool policy | an installed app's server, spawned, sandboxed and gated by the gateway like any other | `serves_managed_tools` keeps the managed policy for Kiro Crew's own servers only; an installed app's tools are gated where the session is (the agent's `tools` and the PreToolUse gate, whose own-server grant follows an adopted record). |
| Absolute self-imports `kiro_crew.apps.builtins.mochi.*` | Relative imports | Hook files load into a synthetic package named after the app (App Kit `manifest-reference.md`, "Importing your own modules"). |
| Host modules imported by name (`kiro_crew.atomic_write`, `platform_compat`, `security`, ...) | the public seams, through `_host.py` | See "Host seams" below. A missing name refuses the operation that needs it; it never falls back to another way of doing it. |
| The page, `/mochi`, compiled into the dashboard | `ui/dist/index.mjs` at `/apps/mochi` | An external app's page is an ES module the dashboard imports. Kiro Crew's adoption pin carries the built-in's legacy route and glyph, so an existing user keeps the sidebar entry, its place and `/mochi`. |
| `fetch(path, {credentials: 'same-origin'})` to the app's routes (`api.ts`) | `appFetch`, the host's scoped client (`useAppApi().raw`) with `fetch`'s shape (`ui/src/host/appFetch.ts`) | The App Kit way to reach the app's own routes; a scoped refusal is turned back into the response it was, so every call site reads as before. |
| `toApiError` from the dashboard's API client | `ui/src/host/apiError.ts` | The same status, body and message for a gateway answer. The dashboard's copy also rewrites a tunnel edge's throttle or sign-in page into its own catalog's sentences; here such an answer reads `HTTP <status>`. |
| `i18nT` and the dashboard's catalogs | `ui/src/host/i18n.ts` and `ui/i18n/<locale>.json` (the same keys) | A bundle cannot read the dashboard's catalogs. The lookup follows the dashboard's rules (base language, then English; plurals; `{{productName}}`; values inserted literally). `tests/catalogs.test.ts` pins that every key a source file names is there. |
| Dashboard components (`Badge`, `Btn`, `Card`, `CardTitle`, `EmptyState`, `PageHeader`, `StatCard`, `Clickable`, `ErrorNotice`) | the host's own, from `@kirocrew/app-sdk/ui` | The SDK exports them. |
| `SimpleSelect` with an action row ("New category…") for the watch form's category picker | the host's `Select` (or a native one), with "New category…" as its last option | The SDK's select takes options only. Choosing it opens the same extra field; a category the server has not echoed yet stays in the list. |
| `fmtDateFields`, `fmtPercent` from the dashboard's formatters | `ui/src/host/format.ts`, the dashboard's behaviour | The SDK exports `fmtNumber` and `fmtDate` but not these two. |
| `i18next.language` in `statsFormatters.ts` | the host's active locale (`activeLocale`) | The same value, read through the SDK. |
| `"iconUrl"`, `"heroImage"`, `"screenshots"` under `/app-assets/mochi/` | `iconPath`, `heroImage`, `screenshots` under `assets/` | An external app ships its own art; the files are the built-in's. |
| Listing copy in the dashboard's catalogs (`apps.mochi.manifest`) | `l10n` in `app.json` for the 12 non-English locales | The listing copy travels with the app. Turkish was added after the port: its texts are the dashboard's where that has them, and this app's own for the rest of the page and the listing. |
| No `"license"` | `"license": "Apache-2.0"` | The built-in's code shipped under Kiro Crew's Apache-2.0 licence, which is this repository's `LICENSE`. Adoption does not compare it. |

One difference from the gateway's handling of a built-in: turning the app off
unloads its modules, so turning it on again within the same gateway run builds a
fresh owner loop, where the built-in restarted the same instance. The queue, the
watch list, the stats and every setting are on disk and are kept.

## The desktop windows

This app declares **no `desktop` block**, on purpose. Mochi's pet, chat panel,
Settings, Avatars and snip windows, and its three global shortcuts, are drawn by
the desktop shell's own Mochi code (`website/electron/mochi/` in Kiro Crew), from
the window pages Kiro Crew still ships at `/app-windows/mochi/{pet,panel,settings,avatar,snip}.html`.
That code finds Mochi by its record's name and `enabled` flag, so it draws exactly
what it draws today over this app's routes, which are the built-in's.

A `desktop` block is not safe yet. A newer gateway can meet an older desktop app:
the desktop app's own bundled gateway is never newer than it, but one installed
separately, run as a service or reached over a tunnel updates on its own. Before
releasing this version, every desktop shell a user can have was loaded in Node
(its real `mochi/index.js` reconcile and, where it has one, its real window host,
with Electron stubbed) and fed the `/api/apps` row an adopted Mochi sends:

| Desktop app | Record with no `desktop` block (this release) | Record that declares `desktop` windows |
|---|---|---|
| 0.12.0 to 0.12.2 (no window host) | the built-in pet, panel and three shortcuts | the same |
| 0.13.0-rc.1 | the built-in pet, panel and shortcuts; the host hosts nothing | the host refuses `displays` and `gutter`, so the same; a block without them makes the host open a second pet beside the built-in one |
| 0.13.0-rc.2, rc.3, the `release/0.13.0` line | the built-in pet, panel and shortcuts; the host hosts nothing | TWO pets: the host's and the built-in's (the built-in reads only `enabled`) |
| Kiro Crew `main` with kirodotdev/KiroCrew#37454 | the built-in pet, panel and shortcuts; the host hosts nothing | the host's pet only, and NO global shortcuts: the built-in stands down but keeps its chords reserved as a plain shell owner, so the host refuses them to this app |

With the app off, no desktop app draws anything in either column.

What a later release that moves the windows here needs:

1. A desktop release that every supported desktop app has: the built-in's code
   stands down for a record that declares `desktop` (#37454) only from Kiro Crew's
   first release that carries it, and the 0.13.0 release candidates do not.
2. Mochi's shortcut reservation handed over to the app (`{ app: true }` in
   `website/electron/mochi/shortcuts.js`, app-kit-platform §35, "One hand-over"),
   so the host may bind `toggle-window`, `hide-all` and `screen-capture` for this
   app once the built-in stands down; until then a hosted Mochi has no shortcuts.
3. The manifest block below. Five windows need App Kit level 119. The capabilities
   the windows use (`screenCapture`, `localFiles`, `gatewayChoice`) are declared
   already, and the owner has approved them with the built-in.
4. `permissions.chatLaunch` with `{"keyPrefix": "mochi-", "agents": ["mochi"],
   "ownKey": true}` (App Kit levels 10 and 120), without which the chat panel can
   show Mochi's chat but neither make it nor have it deleted. The built-in's
   manifest does not declare it, because the built-in called `/api/chat/slots`
   itself, so adoption refuses it today as a wider grant. That is to be settled in
   Kiro Crew first. Deleting also needs level 121.
5. App Kit level 125 (kirodotdev/KiroCrew#60778), where `useChatActivity` tells the
   windows what the chat does. It includes level 124 (#60693), where `useAppEvents`
   first delivers this app's own events to them: below it the pet neither walks when
   Mochi asks nor says anything. It includes level 8, for `platformAccelerators`
   (the per-platform defaults `CommandOrControl+Shift+M/H/X` on macOS,
   `Alt+Shift+M/H/X` elsewhere), and level 7 for `displays` and `gutter` (App Kit §35, "Levelling";
   `scripts/adoption_pin.py` does not read `desktop.windows`, so the level is set
   by hand).

What `app.json` gets then, beside what it has (`permissions` keeps its other
entries):

```json
{
  "minKiroCrewVersion": "0.19.0",
  "permissions": {
    "chatLaunch": {"keyPrefix": "mochi-", "agents": ["mochi"], "ownKey": true}
  },
  "desktop": {
    "windows": [
      {"id": "pet", "entry": "dist/pet.mjs", "kind": "overlay", "displays": "all", "openOnEnable": true},
      {"id": "panel", "entry": "dist/panel.mjs", "kind": "panel", "width": 420, "height": 600, "position": "bottom-right"},
      {"id": "settings", "entry": "dist/settings.mjs", "kind": "panel", "width": 580, "height": 620, "position": "center"},
      {"id": "avatar", "entry": "dist/avatar.mjs", "kind": "panel", "width": 800, "height": 600, "position": "center"},
      {"id": "snip", "entry": "dist/snip.mjs", "kind": "overlay"}
    ],
    "shortcuts": [
      {"id": "toggle-window", "accelerator": "Alt+Shift+M", "platformAccelerators": {"macos": "CommandOrControl+Shift+M"}, "window": "pet"},
      {"id": "hide-all", "accelerator": "Alt+Shift+H", "platformAccelerators": {"macos": "CommandOrControl+Shift+H"}, "window": "pet"},
      {"id": "screen-capture", "accelerator": "Alt+Shift+X", "platformAccelerators": {"macos": "CommandOrControl+Shift+X"}, "window": "snip"}
    ]
  }
}
```

`minKiroCrewVersion` is the first release with level 125. Kiro Crew's `main` was at
0.19.0 when that level was written; check it before the release. The two shortcuts of
the chat and of hiding go to the pet, the window that is always open and knows whether
the chat is.

Until then, deleting the window pages or the shell code from Kiro Crew leaves
every desktop app with no pet.

## The Avatars window

`ui/src/entries/avatar.tsx`, built to `ui/dist/avatar.mjs`. The page is the
built-in's (`avatar.html`, `avatar/main.tsx`, `GalleryPanel.tsx`, `PackEditor.tsx`,
`SpriteImporter.tsx`, `PetdexImporter.tsx`, `ColorCustomizer.tsx` and the modules
they use) with its actions, texts, errors and confirmations. What its shell code
(`website/electron/mochi/avatarWindow.js`) and its own page setup did is done
through the desktop app's window bridge or the dashboard's document:

| Built-in | Here |
|---|---|
| Opened with the pet's "Avatars" and Settings' button (`mochi-avatar:open`) | `open("avatar")` from those windows once they are here; until then nothing opens it |
| Closed with the native title bar | a title bar the page draws (`desktop/WindowRoot.tsx`): the same title, a drag area, and a button that calls `close()` |
| Shown on `ready-to-show` | `ready()` after the first paint |
| 800 by 600, centred, opaque, always on top | the manifest's `width`, `height` and `position`, above |
| A file picked with an `<input type="file">`, a pack exported as a browser download | the same |
| The pet redrawn on the gateway's `mochi:color-map-changed` and `mochi:gallery-packs-changed` | after a save the page tells its own listeners and, with `broadcast`, every other Mochi window (`desktop/bridge.ts`); each reads the saved value again, also when it hears one of the two events (`useAppEvents`) |
| `themes.ts`, which adopted the dashboard's stylesheet and named a few colours of its own | the hosted window is the dashboard's own document; the names are in `desktop/window.css` |
| `mochiLanguage.tsx`, Mochi's own language over the dashboard's | `setLanguageOverride` in `host/i18n.ts`, read from the settings by `WindowRoot` |
| `src/mochiApi.ts`, `panel/panelBridge.ts` and `pet/petBridge.ts` | `mochiApi.ts` and `packDetail.ts`, with the calls this window makes, over `appFetch` |
| The dashboard's focus trap, menu keys, Escape order, inline confirm, Lottie and sprite renderers | copies in `ui/src/host/`, without the dashboard's guide markers and its hidden remote Crew state; Lottie is bundled (`THIRD-PARTY-NOTICES`) |

Differences a person can notice, all from the window seam:

- The window cannot be resized or minimized, and the taskbar does not list it. The
  built-in's could be made larger, or smaller down to 600 by 400.
- Its dialogs sit 14 pixels higher, because the title bar is part of the page.
- It follows the dashboard's installed themes, where the built-in's fell back to
  the default one, and it follows a language changed in the dashboard at once.
- On a host below App Kit level 124 a change made outside Mochi's windows (another
  browser or computer) shows when the window is opened again. From that level on it
  shows at once: `useAppEvents` delivers the two events above to every window.

`Select File` in the pack editor answers "Not available in this build", as it does
in the built-in.

A save ends with an error and writes nothing when what it builds on cannot be
read (the other packs' colours, the saved presets, the rest of an edited pack's
art). The built-in saves anyway and loses them.

Not carried over, because no window calls them: `describeAppearance` and its three
strings. `ConfirmDangerDialog` belongs to the chat panel, and `AnimationResolver`
to the pet; they come with those windows.

## The Settings window

`ui/src/entries/settings.tsx` and `ui/src/settings/`, built to
`ui/dist/settings.mjs`. The page is the built-in's (`settings.html`,
`settings/main.tsx`, `SettingsPanel.tsx`, `MochiInstances.tsx`) with its texts,
errors and the question about unsaved edits.

| Built-in | Here |
|---|---|
| `settingsWindow.js`: 580 by 620, centred, always on top | the manifest's `width`, `height` and `position`, above |
| The native close button asks the page first (`mochi-settings:close-request`) | the title bar's button does (`onCloseRequest` in `desktop/bridge.ts`) |
| Settings' "Appearance Gallery" (`mochi-avatar:open`) and the author's link | `open("avatar")` and `openExternal` |
| Shortcuts kept by `machineStore.js` and bound by `shortcuts.js` on Save | the desktop app's `shortcuts()` and `setShortcut()` (level 3), bound when the keys are pressed |
| The Crew kept by `machineStore.js` and applied by `index.js` | `listGateways()` and `chooseGateway()` (`gatewayChoice`), on Save |
| `GET /api/mcp` | `GET /mcp-servers`, this app's route over `ctx.mcp_inventory` |
| `GET /api/models` | `GET /models`, this app's route over `ctx.model_list` (App Kit level 26) |

The manifest's `desktop.shortcuts` must use these three ids, or the window shows
no field for them: `screen-capture`, `toggle-window` and `hide-all`. Their
defaults are `CommandOrControl+Shift+X/M/H` on macOS and `Alt+Shift+X/M/H`
elsewhere (`platformAccelerators`).

Left out, because no App Kit call reaches them with the permissions Mochi has:

- **Trust**, the whole section, and the line in MCP Servers that repeats it. It
  reads and sets the approval mode of Mochi's chat (`/api/chat/slots`,
  `/api/chat/mode`).
- **The chat model** in LLM Model (`/api/chat/slots/mochi/model`). The background
  model, which is one of Mochi's own settings, is there.

Both are controls of the chat itself, and the chat panel's composer has them.

Differences a person can notice:

- A shortcut changes when its keys are pressed, not on Save, and Discard does not
  take it back. The desktop app accepts a chord only right after the person
  pressed it. It also wants two modifiers and a letter, digit, arrow, function key
  or Space; the built-in took one modifier. A chord it refuses reads "Invalid
  combo". The message for a chord another app has names the shortcut as the window
  does ("Hide All"), where the built-in showed its internal name (`hideAll`).
- After a change of Crew the desktop app opens the window again, from the new Crew,
  where the built-in's closed.
- The window cannot be resized, as with Avatars.
- The tools listed under a server are grouped by the choices stored for it. The
  built-in showed every one as "Needs approval".
- A language chosen here, or in the dashboard, changes the window without losing
  an unsaved edit.

A save writes only the settings that were changed here, so one changed elsewhere
since the window opened stays. The built-in wrote every setting it had read.
Settings that cannot be read show the window's error screen with a button to load
again, a failed save keeps the window open with "Save failed", and a server list
that cannot be read says so instead of reading as empty. The built-in showed
nothing in the first two cases.

The reset is in the chat panel's menu, as in the built-in.

## The pet window

`ui/src/entries/pet.tsx` and `ui/src/pet/`, built to `ui/dist/pet.mjs`. The page is
the built-in's (`pet.html`, `pet/main.tsx`, `PetWidget.tsx` with its hooks,
`PetContextMenu.tsx`, `ContextMenu.tsx`) with its art, walks, bubbles, menu and
timings.

| Built-in | Here |
|---|---|
| `petOverlays.js`: one overlay per display, one of which has the pet | the same, from `displays: "all"`: `onActive` says which copy has it |
| The page's hit boxes and the shell's cursor poll | `setHitRegions` with the pet, its bubble, or the whole display while the menu is open |
| Dragging over displays (`mochi-pet:drag-*`) | `beginDrag`, `onDrag`, `endDrag` |
| `mochi-pet-position.json` | this page's `localStorage` (`mochi:pet-position`); the desktop app keeps the display |
| `mochi:move`, `mochi:notify`, `mochi:mood`, `pet:state-change`, `mochi:color-map-changed` over the page's own socket | `useAppEvents`, the same names; the state and the look are read again every 60 seconds too |
| The menu: Appearance Gallery, Settings, quiet mode | `open("avatar")`, `open("settings")`, `POST /quiet` |
| The menu: Kiro Crew Dashboard, the gateway's address in the browser | `showSession("mochi")`, the Kiro Crew window on Mochi's chat |
| The menu: Hide, and its shortcut (`mochi-pet:hide-all`) | the page draws nothing and closes `panel`, and opens it again if it was open |
| A double click: opens the chat panel, or closes it | `open("panel")`, `close("panel")` |
| The presence beat every 30 seconds, from each display's copy | the same, from the copy that has the pet |
| What Mochi's chat does, heard on the dashboard's socket and told to the backend (`POST /pet-event`) | `useChatActivity("mochi")` (level 125), read by each window itself (`chatState.ts`). The copy that has the pet tells the backend when a turn starts and ends (`POST /pet-event`), also while the pet is hidden |
| The bubble "Mochi needs your approval to continue" | the same, and "Mochi needs your answer to continue" when the chat asks the person something |

The manifest's `hide-all` shortcut must name `"window": "pet"`: the page hides and
shows the pet when it hears it.

The position the built-in kept does not carry over. Its hand-off to the desktop app
(`hostHandOff.js`) copies the Crew and the shortcuts, not the position or the
display. The pet starts once at the bottom right of the display the pointer is on.
After that it stays where it is left, on this computer and for each Crew the windows
load from.

What the pet shows, the first that applies:

1. A walk. It is never cut short; what the chat does shows when it ends.
2. The chat. A turn or a tool that waits for approval: at work. A turn that failed:
   the error face for 3 seconds, as for an error of the backend, and only when the
   turn was seen here, so an old failure does not show each time a window opens.
   While the chat waits for the person's answer the pet rests, under the bubble.
3. The state the backend sets: background work, its errors, asleep.

A mood is drawn over the state, as before. A turn that starts ends a lasting mood
(sleepy, busy) and wakes a sleeping pet.

The bubble of a wait stays until the wait ends. Another bubble covers it only while
that one is shown. A press opens the chat and puts it away on every display, also on
one plugged in later; the next wait says it again.

On a host below level 125, and until the manifest declares `chatLaunch`, the chat
reads as idle, and the pet shows the rest.

What no App Kit call gives the pet with the permissions Mochi has:

- **The chat's messages.** The windows see that a turn runs, not what is said in it.
  The bubble does not name what a tool is to be approved for.
- **The displays.** The page sees the one it is on, so that is the one Mochi's
  `query` lists, and a move to another display by its number walks on this one.
- **The dashboard itself**, without a chat to open it on.

During a turn, a wait included, the backend holds back what Mochi would say in the chat
on its own, unless it is urgent. A turn whose end nobody told (the desktop app closed)
ends after ten minutes (`_CHAT_TURN_MAX_MS`), now for the pet's state and its thinking
time too.

What the numbers in Settings' Memories count from now on:

- **Thinking**: from the start of each turn of the chat to its end, or to the first
  time it waits for the person. The built-in stopped at the first tool, which no window
  sees now. Turns that run while the desktop app is closed are not counted.
- **Messages**, and the longest chat and chattiest day made from them: they stay where
  they are. A turn is not a message: another job can start one, several messages can
  go into one, and one can bring several replies. So its start is not counted as one.

Differences a person can notice:

- The chat opens by itself once, the first time the pet is on the computer. The
  built-in opened it at every start of the desktop app.
- A click on another display does not close the menu.
- A pack with an SVG but no peek of its own shows its own art at the side of a
  display, where the built-in drew the cat's.
- A pack edited while the pet wears it is drawn again at once, and a bubble read on
  one display does not come back on another.
- The keys beside Hide are shown only when they work.
- Quiet mode that could not be set is said ("Save failed"), where the built-in was
  silent.

A copy without the pet draws nothing, walks nowhere and sends nothing.

## The chat panel window

`ui/src/entries/panel.tsx` and `ui/src/panel/`, built to `ui/dist/panel.mjs`. The
chat itself is the App Kit's `ChatPanel` on the chat the built-in used (key and agent
`mochi`), so its history stays. The built-in drew its own (`ChatApp.tsx`,
`ChatPanel.tsx`). What was around the chat is ported.

| Built-in | Here |
|---|---|
| Its own transcript, composer, approval cards, model and approval choices | `ChatPanel` with `conversationOnly` |
| The chat made with `POST /api/chat/slots` | `createChat` when `ChatPanel` says the chat is gone (`onStatus`) |
| The header: name, state, mood, Pins, Watchlist | the title bar the page draws, from `GET /pet-state` and the events |
| The right-click menu | the same rows under a button in the title bar |
| Delete chat history (`DELETE /api/chat/slots/mochi`) | `requestDelete` (level 121): the dashboard asks and deletes |
| Reset: `POST /reset`, then the chat | the same order and texts; the chat goes with `requestDelete` |
| Kiro Crew Dashboard | `showSession("mochi")` |
| The pinned files and the watch list, for which the window grew | beside the chat, over a part of it; one at a time |
| Opening a pinned file's folder | `revealFile` (`localFiles`) |

**Mochi's own messages** (`mochi:chat-push`: a briefing, the result of a watch) came
under the built-in's transcript, until its panel was loaded again, and only while that
panel was there. Here they are above the chat (`panel/Messages.tsx`), whole, newest
last, with their time and a button that puts one away, drawn by the App Kit's
`MarkdownRenderer`. A chat window that opens reads the last 15 from `GET /chat-pushes`,
the list the backend keeps to say nothing twice. It is in memory: a restart of the
gateway or of Mochi, and a reset, end it. What was put away is remembered on this
computer. The pet's bubble of such a message opens the chat window.

As a later improvement they could be a part of the chat. The gateway can write such a
line to a chat to stay (`POST /api/chat/slots/{slot}/note`), and holds it during a turn
by itself, but an app may write one only to a chat it owns, and this one is the
person's. This needs a host call.

Differences a person can notice:

- The chat looks and works as in the dashboard, with the dashboard's greeting,
  suggestions and "Message Kiro Crew". Its composer also has the agent picker, so a
  person can give this chat to another agent.
- Where the built-in's own question stood before a delete, the dashboard's stands.
  A reset has two: Mochi's, then the dashboard's for the chat. On a no to the second
  the window says that everything else was cleared.
- "Clear screen" is gone: the dashboard's chat keeps its transcript on screen.
- The title bar says what the chat does before what the backend says, in the same
  order as the pet.
- The window cannot be resized.
- A change of the watch list or a pin that was not stored says so and changes
  nothing on screen, and a list that cannot be read is not shown as empty. The
  built-in was silent.
- A new interval does not move the next check that is already set. The built-in
  showed a moved one until its next reading.

A person who picks a memory mode on an empty chat gets another chat under another
key. The open window follows it; opened again, it shows `mochi`.

What `ChatPanel` does not give:

- **A link that opens a window of its own** ("Pop out to window", some file and
  picture links): the desktop app opens none for an app. An `https` link goes to the
  browser; the desktop app takes no `http` link, so one does nothing.
- **The dashboard's settings.** "Manage in Settings", "Change default mode" and the
  like in the composer's menus do nothing here.

A file dropped or pasted goes to the composer, as in the dashboard. A picture from the
snip window goes there with `attachRef` (level 122).

## The snip window

`ui/src/entries/snip.tsx` and `ui/src/snip/`, built to `ui/dist/snip.mjs`. The page is
the built-in's (`snip.html`, `snip/main.tsx`) with the dashboard's crop surface
(`SnipOverlay`, `useScreenSnip`), its texts, and its way out: whatever goes wrong
closes it.

| Built-in | Here |
|---|---|
| `snipWindow.js`: a window over the display the pointer is on, hidden until the page has a frame | an `overlay`, which the page shows with `ready()` once it has one |
| The shell gives the window the keyboard, for Escape | `setFocusable(true)` |
| One capture per window, at the screen's own pixels | the same request, made once as the page opens (`screenCapture`) |
| The shell closes it after 90 seconds | the page does |
| The shell opens the panel and sends it the picture (`mochi-snip:result`) | the page opens `panel` and offers the picture over a `BroadcastChannel` (`snip/handOver.ts`) |
| `POST /stat` from the panel | from this page, once the chat window has the picture |

Mochi's windows load from one origin in the desktop app's one session, so a
`BroadcastChannel` reaches from one to the other and takes a picture of any size.
Nothing is written to a file on the way. The chat window asks for a picture when it
opens, and the snip window, out of sight by then, keeps it until the chat has taken
it. A chat window that does not open in the 90 seconds loses it. Any page of the
dashboard's origin in that session can hear the channel, another app's page included;
app pages can reach each other there already. The built-in's way went through the
shell, where no page could hear it.

Differences a person can notice: none is intended. The surface's buttons and text are
drawn without the dashboard's own stylesheet classes, so they may differ by a pixel.

## Host seams

Since 0.1.2 every Kiro Crew service this app uses is a public App Kit seam,
reached through `_host.py`, which names one host module, the backend SDK
(`kiro_crew.apps.backend_sdk`), and reads the rest off the app context. Each
needs App Kit level 28 at the latest, and below it every one reads as absent
and the operation that needs it refuses (`tests/test_host_bridge.py`).

| What the built-in used | Here | Notes |
|---|---|---|
| `atomic_write.atomic_write`, `replace_with_retry` | the backend SDK's `atomic_write` and `replace_with_retry` (level 21) | By reference to the same functions. |
| `owner_only_files.restrict_file_to_owner_soft`, `OWNER_ONLY_FILE_MODE` | the backend SDK's `restrict_to_owner` (level 21), wrapped fail-soft in `_host.restrict_file_to_owner_soft`; the mode as the literal `0o600` | The soft wrapper is the gateway's own rule: an `OSError` is logged and the write goes ahead. |
| `platform_compat.file_lock`, `open_create_or_existing` | the backend SDK's `file_lock` and `open_create_or_existing` (level 22) | By reference. |
| `security.redact` | the backend SDK's `scrub_outbound` (`ctx.scrub.outbound`) | The gateway's outbound pass through the active policy, so an edition companion's patterns apply too, and a link the dashboard would hold back is written as its placeholder. It raises on a host whose companion could not compose, and the sink then sends nothing. |
| `security.is_sensitive_path`, `sensitive_path_refusal`, `is_unverifiable_path_refusal` | the backend SDK's `is_sensitive_path` | The same decision; a path that could not be checked in time is refused as a match is, and `pin_file` now says either may be the reason. |
| `mcp_discovery.list_servers`, `probe_server`, the scope files, `mcp_utils.mcp_server_alias` | `ctx.mcp_inventory` (level 25, `permissions.mcpInventory`, shown at install) | Server and tool names only, never a command, environment or error text. The probe runs only under the operator's consent: switched on in every MCP scope, a scope that cannot be read refuses (`server_disabled` to the panel, as before), one probe per name. |
| The global `mcp.json` read and the probe cache as the reach policy's deny list | `"neutralizeAmbient": true` on each agent entry of `agent_mcp_policy.json` (level 28) | The gateway switches off every global server the entry does not grant, read each time it writes the agent. The inventory's tool names are still listed under `neutralize`, so a denied server has each tool disabled too. |
| `apps.bridges.refresh_app_agents`, `get_app_manifest` | `ctx.refresh_agents()` (level 22) | It runs under the app's lifecycle lock, which an enable holds around `on_startup`, so every start has the agents rewritten by a rewrite scheduled once the hook returns. Until it lands every background spawn waits, and while it failed or was cancelled they are refused; a failure is logged and written to the page's Recent Activity with what resumes it. The seam rewrites only while the gateway's record of the owner's enable stands, so a Mochi turned on before Kiro Crew kept that record (before 0.13.0) and never switched since holds its background checks until it is turned off and on. A settings save rewrites the agents directly. |
| `apps.bridges.app_skills_dir` | `ctx.skills_dir` (level 22) | Bound from the context the gateway hands `register_routes` and `on_startup`. |
| `apps.manager.is_app_enabled` | `ctx.lifecycle.is_enabled()` (level 2) | The built-in's own second check; the registry serves no route while the app is off. |
| `apps.manager.app_data_dir` in the MCP server | the record's own `data/` beside the server; a tree that is no installed record uses the data home its environment names | The stdio server has no context. |
| `mcp_shared.run_mcp_stdio_loop`, `call_tool_with_logging`, `validation` | the backend SDK's `serve_mcp_tools` (level 28) | The gateway's loop, the same fail-closed argument checks against the published schemas, and one Security Event Log row per call attributed to `app:mochi`. |
| `hooks.safe_read_file`, `safe_read_file_bytes`, `FileTooLargeError` | the backend SDK's `read_bytes_nofollow` and `FileTooLargeError` | A tightening: an installed PetDex pet's `pet.json` or spritesheet that is a link, a hardlink or outside the pet's folder is refused as a sensitive one was. |
| `messaging.raster.sniff_raster_mime`, `SNIFF_BYTES` | the backend SDK's `sniff_raster_mime` and `RASTER_SNIFF_BYTES` (level 14) | By reference. |
| `constants.WINDOWS_DEVICE_STEMS`, `apps.spawn_sdk.SpawnError` | the backend SDK's `WINDOWS_DEVICE_STEMS` (level 21) and `SpawnError` (level 22) | The same constant and class. |
| `user_json.loads_user_json` | not used | Only the global `mcp.json` and scope reads used it, and the gateway now does both. |

Every desktop app still draws the five desktop windows from Kiro Crew (see "The
desktop windows" above).

## Tests

| Built-in | Here | Notes |
|---|---|---|
| `src/kiro_crew/apps/builtins/mochi/tests/test_*.py`, Kiro Crew's `test/test_mochi_*.py` | `tests/test_*.py` | Imports changed; Kiro Crew is a pinned test dependency (`tests/requirements.txt`), so the suites exercise the real host modules as they did. Direct handler calls run with the app context a registry dispatch carries (`tests/conftest.py`); a suite that registered the built-in's routes on an aiohttp application mounts the route records the way the registry serves them (`tests/routes_harness.py`). The source scans read this tree. `TestLifecycleHookResolution` (the built-in's dotted hook resolution) became `tests/test_hook_loading.py`, which drives the gateway's own loader and dispatcher over an installed copy. `test_mochi_owner_gate.py` checks the same 403 `owner_only` through `ctx.require_owner`. |
| (none) | `tests/test_manifest_contract.py`, `tests/test_routes_table.py`, `tests/test_mcp_launch.py`, `tests/test_no_host_imports.py`, `tests/test_host_bridge.py` | The manifest held to the built-in's, no `desktop` block, the committed bundle's imports; the route table; the manifest's MCP launch started as the gateway starts it, answering from the app's data directory; only `_host.py` reaches Kiro Crew, and only the backend SDK by module path; how `_host.py` refuses on an older gateway. |
| `website/src/test/MochiPageCoverage.test.tsx` and the page-module tests under `website/src/apps/mochi/` | `ui/tests/` | Run under happy-dom with the polyfills Kiro Crew's suite installs. The category picker's tests choose "New category…" from the host's select.  |
| The Avatars window's tests: `website/src/test/` (`GalleryPanelCoverage`, `ColorCustomizerCoverage`, `MochiPackEditorCoverage`, `MochiSpriteImporterCoverage`, `MochiSavePresetFocus`, `MochiApiCoverage`), those under `website/src/apps/mochi/`, and those of the inline confirm and the two renderers | `ui/tests/`, same names | Imports changed. A file that covers several windows keeps only this window's cases. `MochiApiCoverage` also holds the pack cases of `mochiApiSeam.test.ts`. |
| `mochiWindowEntriesCov80.test.tsx`, `mochiLanguage.coverage.test.tsx` | `ui/tests/windowRoot.test.tsx` | The same promises over the window bridge: shown after the first paint, closed from the title bar, nothing without a bridge, Mochi's own language. |
| `MochiWatchlistPanel.coverage`, `MochiPinnedChipA11y`, `MochiChatAppCoverage` | `ui/tests/panelWindow.test.tsx` | The cases that still apply, driven through the whole window. Those of the built-in's own transcript and composer have no subject here. |
| `snip/main.coverage.test.tsx`, `SnipOverlay.test.tsx`, `useScreenSnip.test.ts` | `ui/tests/snipWindow.test.tsx` | The same promises over the window bridge, and the picture's way to the chat window. |
| (none) | `ui/tests/catalogs.test.ts` | Every key a source file names is in the bundled English catalog. |
| The Mochi cases of Kiro Crew's `test_windows_held_file_renames.py`, `test_windows_replace_retry_sweep.py`, `test_secret_file_owner_dacl.py`, `test_regex_anchor_contract.py` and `test_redaction_call_sites.py` | `tests/test_mochi_core_contracts.py` | Moved here with the deletion of the built-in copy: a held pack file on Windows, the sharing-violation retry of the queue and activity-log writers, their owner-only temp files, the validators' `\Z` anchors and the browser-sink redactor. |
