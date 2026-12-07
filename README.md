# Elsewhere Mobile

Expo (SDK 58, New Architecture) client for the [Elsewhere](../elsewhere) self-hosted social platform:
microblog posts, reels, long-form articles, Q&A and community discussions, and messaging.

## Run

```sh
bun install
cp .env.example .env.local   # optional: pre-fill the server URL, or EXPO_PUBLIC_USE_MOCKS=1
bun run go                   # quickest: open in Expo Go (scan the QR code)
bunx expo run:ios            # or run:android — full dev build
```

Expo Go works because every native module except MMKV ships inside it; in Expo Go,
storage falls back to expo-sqlite's synchronous kv-store (`src/core/storage/kv.ts`). Dev and
production builds use MMKV.

Checks: `bun run typecheck`, `bun test`, `bunx expo lint`, `bunx expo-doctor`.

## Architecture

```
src/
  app/            Expo Router routes only (thin files re-exporting feature screens)
    (tabs)/       Home · Moments · Worlds · Messages · Explore on the platform tab bar
  features/
    feed/         unified home feed, content cards per kind, reusable NodeList
    compose/      one composer per kind (post, moment upload, question, discussion, World)
    moments/      full-screen vertical reels, double-tap like, comments sheet
    threads/      post replies, nested discussion trees, Q&A with votes and accepting
    worlds/       Worlds / Discussions / Answers tab, World pages, join and leave
    blogs/        article reader (native Markdown rendering), directory, Markdown editor
    studio/       your workspace: create anything, drafts, published articles
    explore/      search people, Worlds and writing; browse when not searching
    messages/     conversations, live chat with swipe-to-reply and typing indicator
    profile/      profiles, follow, message, edit profile, sign out
    auth/         welcome (choose a server), sign in and create account
  ui/             design system ported from the web app: tokens, fonts, icons, kit
  core/
    content/      ContentNode union, social models (Profile, World, ChatMessage…), Markdown → AST
    api/          DTOs, adapters, HTTP client, ContentRepository → AppRepository (REST + mock)
    query/        QueryClient + persistence, keys, node cache, optimistic pipeline, list hooks
    storage/      MMKV / expo-sqlite (Expo Go) / localStorage (web) key-value stores
    mocks/        fixtures in exact Django wire shape + a full in-memory backend
```

**One content model.** Every post, reel, article, question, answer, discussion and reply is a
`ContentNode`, discriminated by `kind`. IDs are namespaced (`post:12`, `article:12`) because the
backend's integer keys are per table.

**One interaction pipeline.** Likes, bookmarks and votes all go through
`useNodeInteraction(id).interact(action)`. It patches every cached copy of the node (details, threads,
infinite feeds), runs serially per node, rolls back relatively on error and reconciles server counts.
`HttpContentRepository` hides each kind's endpoint quirks (toggle endpoints, POST/DELETE pairs,
vote-clears-on-repeat) and converges if the client's view was stale.

**REST, not GraphQL.** The backend is Django REST + Channels, so the client talks REST behind the
`ContentRepository` interface. Swapping the transport later only touches `core/api`.

## Design

The UI mirrors the web app's phone-width layout (`elsewhere/src/redesign.css`, `index.css`):
the same colour tokens (dark and light, following the system appearance), Geist / Newsreader /
Space Grotesk, the web's own SVG icon drawings, and its measured spacing (17px gutter, 36px
avatars, 52px content indent). Platform features replace web chrome: native tab bar with SF Symbols
/ Material icons, native pull-to-refresh, haptics on like/bookmark/tab switch, the share sheet on
long-press, hardware video decoding with a single active player, and iOS automatic scroll insets.

## Navigation

The web app has nine sections; phones get five tabs (the Android limit), and the rest are one tap away:

| Tab | Contains |
|---|---|
| Home | For you / Following feed, Write button (posts, and a switch to every other kind), your profile |
| Moments | Vertical photo and video reels, upload (library or camera), comments |
| Worlds | Worlds, Discussions and Answers as three sections, each with its own create button |
| Messages | Conversations with unread badge on the tab, live chat, new message |
| Explore | Search, plus entry points to Blogs and Studio, people to follow, Worlds, latest articles |

Composers and pickers open as native sheets; the article editor and moment upload as full-screen modals.

## Servers and sign-in

On first launch the app shows **Welcome to Elsewhere!** and asks for a server URL. `http://` and
`https://` both work (a bare `host:port` gets `http://`), and the app checks `/api/v1/health/` before
continuing. The choice is stored on the device; **Change server** on the sign-in screen goes back.

The sign-in screen also creates accounts (`auth/register/`). If the server requires email
verification, the app asks you to open the emailed link and then sign in. Sign-in uses the web
app's CSRF + refresh-cookie flow; the cookie is kept by the platform's cookie store.

Plain HTTP is allowed on both platforms (`NSAllowsArbitraryLoads` on iOS, `usesCleartextTraffic` on
Android via `expo-build-properties`); rebuild dev clients after changing these.

On **web**, the server must list the page's origin (e.g. `http://localhost:8081`) in its
`FRONTEND_ORIGINS`, which drives both CORS and Django's trusted CSRF origins.

## Mock mode

`EXPO_PUBLIC_USE_MOCKS=1` skips the welcome screen and runs on `MockAppRepository`, an in-memory
backend: posting, uploading, publishing, joining Worlds, answering and messaging all work, and people
reply to your messages after a couple of seconds over a simulated socket. State resets on each launch.

## Backend gaps the mobile client works around

- No unified feed endpoint: the home feed merges `posts/feed`, `moments`, `blogs` and `questions` client-side.
- Posts have no media. `PostDTO.media` is a *proposed* optional field; mocks use it for carousels and inline video.
- Articles have no likes/bookmarks; questions have no votes (`CAPABILITIES` in `core/content/interactions.ts`).
- Auth is browser-oriented (HttpOnly refresh cookie + CSRF). The app reuses it with an explicit
  `Origin`/`Referer` and the native cookie jar; a token-in-body flow would be more robust.
- Article detail is looked up by slug, so articles are routed by slug rather than by node id.
- Discussion replies return a flat object, so the app reloads the thread to place a new reply.
