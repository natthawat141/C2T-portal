# C2T Member Portal

The member Portal covers sign-in, Welcome, onboarding, Home, Programme, attendance, weekly reflection, Events, groups, member directory, Feed, Profile, student card, Chat, and the member-care queue.

## Local preview

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Open [the local Portal](http://127.0.0.1:8775/login). Enter a synthetic contact such as `alex@demo.com` and use `123456` in the OTP demo. The preview stores session and fixture data in memory. Restarting the server clears it.

- A contact containing `pending`, `none`, or `suspended` opens the corresponding access screen.
- A contact containing `savefail` exercises the first-save error and retry. Use a new synthetic address to repeat the scenario.
- The Vite development build exposes the QA screen chooser when sign-in or onboarding is opened with `?demo=1`. The desktop navigation and mobile bottom bar share Home, Schedule, Community, Chats, and Me. On mobile the C2T bar with alerts and language lives on Home. Conversation screens show only the room controls. Home highlights the current or next confirmed appointment and relevant materials. Home links to the pending weekly reflection or its saved draft until closing. After submission, members can review their answers. Community links the feed, directory, and group.
- Choose English, Thai or Simplified Chinese on the first visit. The browser remembers the selection. Use the globe during sign-in or setup to change language without losing typed text, or [preview the language screen](http://127.0.0.1:8775/login/language). Photos are cropped to a square in the client and saved as a small JPEG. Me lets members update their photo and open a full-screen student card. Settings contains profile visibility, language, chat notification switches, help with personal data, and sign-out confirmation. Muted rooms are excluded from the navigation count.
- The local demo uses a sample image from the previous programme in the club feed. Use synthetic data for all tests. Shared profiles can show an avatar in the directory, direct chats and posts. A hidden profile does not suppress the name on authored messages or posts.
- Schedule combines classes and accepted events. Open Events to manage invitations, or switch to Learning materials, Attendance, and Weekly reflection. Upcoming and past sessions have separate views and session details. The preview stores a private draft or submission for each member and completed session in memory.
- **View event** opens a shareable member URL with the event details and RSVP. The listing and detail view read the same member response. Feed supports text or photo posts, full-size photo viewing, three reactions and comments.

### Try conversations with two accounts

Use separate browser profiles or a regular window and a private window. Sign in with two distinct synthetic contacts and complete each profile. In Chat, start a new conversation with the other account, or open the shared demo group. For the member-care inbox and Help Center queue, sign in as `care@demo.test`.

Open **…** on a conversation or open its settings to pin or unpin it, mute it, or give a direct contact a private nickname. Search accepts either name. **New chat → New group** opens the participant picker. The current demo allows 1–49 other eligible contacts and includes the creator. This chat has its own membership list, independent of the programme group in Community. These changes survive a page reload and last until the preview server restarts.

Conversations use the HTTP API and refresh active data every few seconds. The server owns group and direct conversation history, unread markers, receipt of member-care requests, and message IDs used for retries. The browser keeps unsent text, quoted-message context, and upload state for the active room. The ChinThai Essentials pack is bundled from its [approved Figma artwork](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/?node-id=331-30698).

## Member experience coverage

[Member Platform, node 331:28084](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/?node-id=331-28084) guides features and interactions. The C2T portal keeps its own artwork and navigation. The table describes the local preview. It does not imply a visual or interaction test of every frame.

| Figma section | Try in the portal | Preview boundary |
| --- | --- | --- |
| 01 Access and profile setup | `/login`, verification, resume and edit preferences | Synthetic accounts and OTP |
| 02 Home, learning and group | `/home`, `/programme?learning=1`, `/group` | Sample scores and history. The preview assigns Group A within the cohort. Files are sample texts. |
| 03 Chats and member care | `/chats`, search, new conversations, group settings, media and 12 ChinThai Essentials stickers | Polling. Translations cover sample phrases only. |
| 04 Message actions | Open message options to reply, react, hide a message locally or recall your own message | Server keeps per-viewer removal and recall history in memory. |
| 05 Events | `/events`, `/events?passes=1`, `/events?create=group` | RSVP and cancellation work locally. No admission QR or live check-in. |
| 06 Weekly reflection | `/programme/reflection`, draft, review, submit, read-only answers | Sample deadline seven days after each session. |
| 07 Community feed | `/feed`, post to club or friends, attach a photo, comment, react, edit, delete and report | Reports remain in local server memory. |
| 08 Directory and profiles | `/members`, `/friends`, `/account/edit`, member requests, block, cover and visibility | Public profile visibility gates the bio and location settings. Birthday stays private. |
| 09 Student card | Me → Open student card → Show full screen (`/account/card`) | The preview generates a sample `studentId`. For a real enrolment the programme supplies that identifier separately from the card and membership numbers. |
| 10 Settings and updates | `/updates`, `/account/settings`, `/support` | Per-device alert preferences filter in-app updates. No push delivery. |

The [community contract](contracts/community.openapi.yaml) covers group events, posts, feedback and profiles. The [social contract](contracts/social.openapi.yaml) covers member relationships, post edits and reports. The [chat contract](contracts/chat.openapi.yaml) covers private media, chat preferences, groups, deletion and reactions. All are referenced by the main specification.

## Source ownership

| Area                                          | Location                                                          |
| --------------------------------------------- | ----------------------------------------------------------------- |
| Route definitions and access boundaries       | `src/App.tsx`, `src/state/session.tsx`                            |
| Shared member shell and responsive navigation | `src/components/layout/MemberPortalLayout.tsx`                    |
| Access, onboarding and core member routes     | `src/pages/access/`, `src/pages/onboarding/`, `src/pages/member/` |
| Inbox, conversation and composer              | `src/components/chat/`                                            |
| Member-care requests                          | `src/pages/support/`, `server/supportMock.mjs`                    |
| HTTP clients and shared response types        | `src/api/access.ts`, `src/api/portal.ts`, `src/api/types.ts`      |
| Shared controls, theme and translations       | `src/components/ui/`, `src/styles/`, `src/i18n/`                  |
| API contracts and Vite preview fixtures       | `contracts/`, `server/`                                           |

## Backend integration

[The OpenAPI entry point](contracts/openapi.yaml) describes the Portal-facing HTTP contract. [Access and onboarding](contracts/access.openapi.yaml) defines the sign-in, resume and completion payloads. UI routes use the same HTTP client in both preview and connected modes.

- Default calls go to `/api/v1` on the same origin. Set `VITE_API_BASE_URL` to a custom base including its API prefix. The client sends credentials with requests.
- With no configured API base, Vite dev and preview can serve the sample endpoints. Set `VITE_ENABLE_MOCK_API=false` to disable them for a same-origin upstream. A configured API base disables the fixture middleware. For static hosting, route Portal URLs to `index.html` and forward same-origin API traffic to the upstream service.
- Staging acceptance requires the real session and OTP provider, backend checks for membership and conversation/document access, and tests with approved and unauthorized accounts. Preview data and the demo OTP are for local testing.
- Profiles retain a private date-only birthday field. The directory response includes only member-facing information according to profile visibility.
- The local preview uses an in-memory server datastore for conversations, uploads, Feed, RSVP, and help tickets. Production requires the upstream API to supply durable storage, a verified staff role, persistent attachment storage, and authorization for each room and member operation. The Portal currently refreshes chats by polling rather than push delivery.

## Verification

```sh
npm run format:check
npm run lint
npm run build
npm run test:contract
npm run test:browser
```

Run the browser suite against an active preview. Set `CHROME_PATH` for a locally installed Chrome or `PREVIEW_URL` to point to another preview. Set `SHOT_DIR` to save screenshots during the suite.
