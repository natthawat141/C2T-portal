# C2T Portal

**[เริ่มซ้อมเปิดรุ่นบน PostgreSQL](PORTAL-LAUNCH.md)** ครอบคลุม Portal สมาชิกและ Workspace ของ Root, RM และ BD ใช้ `npm run build:portal` และ `npm run start:portal` ตามคู่มือ การเปิดรับข้อมูลจริงยังรอระบบยืนยันตัวตนและการซ้อมกับทีม

## เลือกคู่มือตามงาน

| ต้องการทำอะไร | เริ่มอ่านที่นี่ |
| --- | --- |
| จัดทีม ทบทวนงานประจำวัน หรือลอง Ask AI | [กระบวนการทำงานและเกณฑ์ตรวจ](OFFICE-HANDOFF.md#team-work) · [คู่มือ Workspace](OFFICE-HANDOFF.md) |
| เปิดรุ่นและดูแลระบบ | [เปิดรุ่นและกู้คืน](PORTAL-LAUNCH.md) · [ฐานทดสอบ PostgreSQL](docs/POSTGRES.md) · [API](apps/api/README.md) |
| ตรวจขอบเขตที่เสนอและลำดับพัฒนา | [ข้อกำหนดผลิตภัณฑ์](docs/PRODUCT-REQUIREMENTS.md) · [แผน Workspace](docs/WORKSPACE-PRODUCT-PLAN.md) |
| ทดลองหน้าสมาชิกและหลังบ้านเดิม | [การออกแบบ](docs/DESIGN.md) · [สถานการณ์รายรุ่น](docs/COHORT-UX-PLAN.md) · [คู่มือหลังบ้านเดิม](BACK-OFFICE.md) |
| แก้โค้ดและตรวจงาน | [โครงสร้างแอป](ARCHITECTURE.md) · [กติกาและคำสั่งตรวจ](AGENTS.md) · [บทเรียนทีม](PRODUCT-LESSONS.md) |

## ระบบสาธิตและชุดพัฒนาเดิม

ส่วนถัดไปเป็นตัวอย่างหน้าจอและคำสั่งพัฒนาด้วยข้อมูลสมมติ เช่น `npm run dev` กับ SQLite ชุดเปิดรุ่น PostgreSQL เริ่มจากฐานว่างและพัก Feed

## Public member preview on Cloudflare

[Open C2T](https://c2t-portal.bill-natthawat.workers.dev). Choose a language, preview Ruby, Modern or Classic and confirm. Ruby is preselected for a new visitor. Returning visitors who picked only a language go straight to the theme step. To revisit both choices, use **Change language and theme** on the demo entry screen.

Only use sample data. The demo runs in browser memory and resets on reload. Its theme uses a separate browser key because the demo member ID changes on reload. No Workspace, database or OTP delivery service is attached.

Run `npm run build:worker-preview`, then `wrangler dev --local --config wrangler.preview.jsonc`. Run `PREVIEW_URL=http://127.0.0.1:8787 npm run test:worker-preview` in another terminal, using the port Wrangler reports. Set `CHROME_PATH` if needed. For an approved release to the existing C2T preview account, run `wrangler deploy --config wrangler.preview.jsonc`, then rerun the same test with the public URL. Keep the normal member and staff builds separate.

## Start without demo records

ใช้ `npm ci` ครั้งแรก แล้วเปิดด้วย `npm run dev` หรือ `npm run dev:clean` ระบบเริ่มจากฐานว่างเมื่อยังไม่มีไฟล์ `apps/api/.local/portal-clean.db` หากเคยสร้างข้อมูลแล้ว ระบบจะใช้ข้อมูลเดิมทุกครั้งที่เปิดใหม่ ใช้เฉพาะอีเมลทดสอบ รหัส OTP อยู่ในเครื่องและไม่มีการส่งอีเมลจริง

### จากบัญชีแรกถึงการคุยกับ RM

ตัวอย่างนี้ใช้หนึ่งรุ่น ชื่อและอีเมลทุกบัญชีต้องกรอกเอง สลับเจ้าหน้าที่ด้วยการออกจากระบบก่อนเข้าบัญชีถัดไป เปิดหน้าสมาชิกคู่กับหน้าเจ้าหน้าที่ได้ในเบราว์เซอร์เดียวกัน

| ขั้น | ผู้ทำรายการ | วิธีทำและผลที่ควรเห็น |
| --- | --- | --- |
| 1 | ผู้อำนวยการ | เปิด [สร้างบัญชีแรก](http://127.0.0.1:8788/admin/) กรอก `director@c2t.test` แล้วกด **สร้างบัญชี** → **ขอรหัสยืนยัน** → **กรอกรหัสทดสอบ** → **เข้าสู่ระบบ** หากปิดหน้าก่อนสร้างรุ่น ให้เข้าด้วยอีเมลนี้อีกครั้ง |
| 2 | ผู้อำนวยการ | กรอกเลขรุ่น 1 ชื่อ Founding Edition หัวหน้าทีมดูแลสมาชิก `lead@c2t.test` และผู้ดูแลระบบ `super@c2t.test` กด **สร้างรุ่นและบัญชีทีมงาน** เมื่อสำเร็จ หน้าตั้งค่าครั้งแรกจะปิด |
| 3 | `lead@c2t.test` | ไปที่ **ทะเบียนสมาชิก** → **เพิ่มสมาชิก** ใส่ชื่อ มะลิ ทดสอบ และ `mali@c2t.test` แล้วกด **อนุมัติ** ที่รายการของมะลิ |
| 4 | `super@c2t.test` | ไปที่ **บัญชีเจ้าหน้าที่** → **สร้างบัญชี** กรอก `rm@c2t.test` บัญชีนี้ยังดูแลสมาชิกไม่ได้จนกว่าจะเปิดสิทธิ์ |
| 5 | `lead@c2t.test` | ไปที่ **รายการสิทธิ์** → **ขอสิทธิ์** เลือกบัญชี RM ที่เพิ่งสร้าง บทบาท **Support** ทีม `main` ระบุวันสิ้นสุดในอนาคตและเหตุผล |
| 6 | ผู้อำนวยการ แล้วจึงผู้ดูแลระบบ | ใช้ `director@c2t.test` กด **อนุมัติ** คำขอ แล้วใช้ `super@c2t.test` กด **เปิดสิทธิ์** ในรายการเดียวกัน |
| 7 | `lead@c2t.test` | ที่ **ทะเบียนสมาชิก** เลือก `rm@c2t.test` ในช่อง **ผู้ดูแลหลัก** ของมะลิ ตรวจว่าอยู่รุ่น 1 |
| 8 | `mali@c2t.test` | เปิด [หน้าสมาชิก](http://127.0.0.1:8788/login) ลงชื่อเข้าใช้ด้วยรหัสทดสอบ ทำประวัติให้ครบ แล้วส่งข้อความถึงทีมดูแลสมาชิก (RM) เช่น “ขอทราบวิธีเปิดบัตรผู้เรียนค่ะ” |
| 9 | `rm@c2t.test` | เปิด [หลังบ้าน](http://127.0.0.1:8788/admin/) → **แชตกับสมาชิก** เลือกมะลิ ตอบกลับ แล้วดูคำตอบในหน้าสมาชิก ทั้งคู่คุยกันได้โดยไม่ต้องเปิดเคส |

`npm run test:first-run` ตรวจลำดับนี้ผ่าน API และการอ่านแชตหลังรีสตาร์ตบนฐานชั่วคราวแยกจากฐานที่เปิดให้ทดลอง ระบบตั้งค่าครั้งแรกเปิดเฉพาะในคำสั่งพัฒนาแบบฐานว่าง ห้ามเปิดพอร์ต 3781, 8788 และ 8789 สู่สาธารณะ หากต้องการดูข้อมูลตัวอย่างในหน่วยความจำ ใช้ `npm run dev:mock`

## Local C2T Workspace review

After installing the workspace dependencies, run `npm run dev:office` here. Open [Chen Wei’s member app](http://127.0.0.1:8919/home?as=c1-e1) and [the assigned RM’s inbox](http://127.0.0.1:8917/admin/office.html?as=rm&cohort=c1&view=chats&id=rm.c1-e1) in separate tabs. Both use the same loopback Office API on port 3917 and review SQLite database. The [cohort report](http://127.0.0.1:8917/admin/office.html?as=root&view=report&cohort=c1) includes Ask AI. The local workspace and mock preview use separate data.

Use only synthetic information here. Never expose review identities or this database publicly. See the [Thai walkthrough and checks](OFFICE-HANDOFF.md) for demo scope, OpenRouter usage and the disposable end-to-end checks in `npm run test:connected`.

## Independent applications

Install once at the repository root with `npm ci`. The npm workspaces share a lockfile. Each app owns its entry point, dependencies, build and output directory.

| Workspace | Run on its own | Build | Output |
| --- | --- | --- | --- |
| [Member](apps/member/) | `npm run dev:member` on [8788](http://127.0.0.1:8788/login) | `npm run build:member` | `apps/member/dist` |
| [Admin](apps/admin/) | `npm run dev:admin` on [8789](http://127.0.0.1:8789/admin/) | `npm run build:admin` | `apps/admin/dist` |
| [API](apps/api/) | `npm run dev:api` on [3781](http://127.0.0.1:3781/api/v1/health) | `npm run build:api` | `apps/api/dist` |

Use either the two separate frontend commands or `npm run dev:sqlite` to run both on those ports. The paired launcher also forwards existing links under `http://127.0.0.1:8788/admin` to Admin and preserves query parameters. Both apps proxy `/api/v1` to the local NestJS service. Staff and member sessions have different cookies. Ports alone do not isolate cookies on the same host.

Shared packages contain the [HTTP client](packages/api-client/), [data types](packages/types/), [staff role codes and labels](packages/permissions/), [QR controls](packages/qr/) and [brand assets](packages/brand/). Keep component libraries and global styles local to each app. Permission checks remain in the [API policy](apps/api/src/admin/policy.ts).

Run `npm run build` to build all three. Static hosts must serve Member from its own output at `/` and Admin from its own output at `/admin/`. Preserve query strings on redirects from `/admin`. Give each app its own index fallback after routing API requests. The two static builds require a configured API. Keep local OTP and fixtures on loopback. Production Admin contains neither the role picker nor the mock workspace. Run `npm run test:apps` after building to check both outputs in separate preview servers.

Vite reads public environment settings from each app directory. Keep API secrets and SQLite files inside the API workspace or in the deployment environment. Existing local API data moved with the directory from `backend/.local` to `apps/api/.local`. Check any absolute paths in local launch scripts before using an existing database.

## Connected release checks

Build the member app, staff workspace and API with `npm run build`, then run `npm run test:built-connected` with Chromium or set `CHROME_PATH`. The test serves both production bundles against the local Nest API with a new, disposable SQLite database. It signs in with the test-only local provider, exercises attendance, sends a member message to an assigned RM, completes a private follow-up, and checks Thai, English and Chinese service queues. Run `npm run test:apps` separately for bundle separation and login boundaries. The Office review client and simulated accounts remain isolated.

Run `npm run test:service-regressions` on the same builds for cross-tab writes, interrupted ticket and follow-up submissions, RM reassignment and deal queues. It starts a fresh Nest server with disposable SQLite data and separate member and staff browsers. Set `SHOT_DIR` to a private local folder for screenshots. The test interrupts the response after verifying a committed write and separately drops a request before delivery. This checks the local SQLite flow only.

For a production process, set `C2T_PUBLIC_ORIGIN` to the exact public HTTPS origin without a path or trailing slash. Serve both apps and the API behind that origin. Provision `C2T_OTP_SECRET` with at least 32 random bytes from a secrets manager, shared across API processes. Rotation invalidates outstanding codes. Set the delivery provider and sender in the API environment. Do not use local OTP, a demo role picker or review credentials in production. The isolated PostgreSQL rehearsal can run these same built browser scenarios via a Nest test provider. For current PostgreSQL startup, authentication and deployment checks, use the [launch guide](PORTAL-LAUNCH.md).

## Member care acceptance scenarios

- A learner asks where to meet just before class. Home opens the same RM conversation as Chats. An assigned RM can answer in the care inbox. Without a live RM, a lead must be able to pick up the work. Another cohort, a former owner or an unrelated staff role cannot open the conversation. A handover keeps the member’s history and tells them who now handles the question.
- Lose connectivity during send, return to the inbox and reload the same tab. The pending text remains recoverable in the correct room without sending a second copy. Sign-out removes the recovery data.
- Delay delivery for more than one page, reconnect and read from the first unread message. No gaps, no automatic read on a wide inbox, no position jump while reading, and no read acknowledgement for an unseen reply.
- Validate the built member and staff apps against a temporary Nest database after sign-in. Exercise both directions of a reply, check access boundaries and verify that preview-only actions do not issue unsupported requests.

## Portal with a local NestJS API

Use this mode to test member and staff workflows against the **same SQLite database**. Use Node 22.18+ in the 22.x line or Node 24+. Run these commands from the Portal root.

```sh
npm ci
npm run db:setup -w @c2t/api
npm run dev:api
```

In a second terminal run `npm run dev:sqlite`. Open [member login](http://127.0.0.1:8788/login) as `member@c2t.test` or [staff login](http://127.0.0.1:8788/admin) as `admin@c2t.test`. Request a code and choose **Fill test code** or **กรอกรหัสทดสอบ**. Use synthetic data only. This development mode returns a local challenge to the browser and does not prove control of a mailbox or phone.

In local SQLite mode open [Choose a test role](http://127.0.0.1:8788/admin?dev=roles) or use **เลือกบทบาททดสอบ** on the staff login screen. Use **สลับบทบาท** in the header to change accounts. Choose **สำรวจงานทั้งรุ่น** to explore the [back-office workflow and acceptance criteria](BACK-OFFICE.md) with combined Support Lead, Director and BD grants in the demo cohort. Tech Admin remains a separate staff-account workspace. [The staff workflow](apps/api/README.md#วิธีทำงานสำหรับทีมเล็ก) starts with Support Lead, assigned Support, BD, Program Director and Tech Admin. Five specialised roles and a second Tech Admin are available under **บทบาทเฉพาะทางและบัญชีทดสอบ**. All roles use the seeded accounts and the existing local OTP flow. Each selection replaces the staff session for this browser profile. Use separate profiles for simultaneous sessions. The picker does not grant permissions or reactivate disabled accounts. Changes are saved to the local database.

Staff access is limited by role, cohort, team, language queue, assignment and time. [Test accounts and approval flows](apps/api/README.md#สิทธิ์เจ้าหน้าที่ในฐานทดสอบ) include `director@c2t.test` for cohort creation, `admin@c2t.test` for enrolment, `center@c2t.test` for Thai tickets and `super@c2t.test` for staff accounts. Suspending a member, restoring access and withdrawing a published class require independent review. The static Worker preview does not enforce these local API policies. Members can complete onboarding, edit their profile, switch between approved cohorts, see a personal student card and browse visible profiles in their active cohort. Classes, student IDs and tickets are cohort-specific. Profile edits apply to the same person across cohorts.

Run `npm run test:sqlite` with a Playwright Chromium installation or set `CHROME_PATH` to the browser executable. This test launches a temporary API, database and Vite instance, independent of the development database. See the [API notes](apps/api/README.md) for details.

## Local preview

Use the Node.js version above.

```sh
npm ci
npm run dev:mock
```

Open [the local Portal](http://127.0.0.1:8775/login). Enter a synthetic contact such as `alex@demo.com` and use `123456` in the OTP demo. The preview stores session and fixture data in memory. Restarting the server clears it.

- **Me → App theme** shows the current theme below the language setting. Tap a preview to choose Modern, Classic or Ruby, then tap **Done** to close the picker. The same previews are available in **Me → Settings**. Each member’s choice is local to this browser and site. Other tabs for the same account update immediately. A private or storage-restricted browser can lose the choice. After sign-out the app returns to Modern. The first visit can preview a different theme before sign-in. This setting does not affect the student card, permissions or Admin.
- A contact containing `pending`, `none`, or `suspended` opens the corresponding access screen.
- A contact containing `savefail` exercises the first-save error and retry. Use a new synthetic address to repeat the scenario.
- The Vite development build exposes the QA screen chooser when sign-in or onboarding is opened with `?demo=1`. The desktop navigation and mobile bottom bar share Home, Schedule, Community, Chats, and Me. On mobile the C2T bar with alerts and language lives on Home. Conversation screens show only the room controls. Home highlights the current or next scheduled appointment, with a direct link to the RM conversation. Class materials are available in the session details and Documents. Home links to the pending weekly reflection or its saved draft until closing. After submission, members can review their answers. Community links the feed, directory, and group.
- On the first visit, [tap a language](http://127.0.0.1:8775/login/language) to open a separate theme screen. English appears first and sets the initial heading on every device. A confirmed choice of Thai, Simplified Chinese or English is remembered. Ruby is preselected for new visitors. Preview a theme, go back to change the language if needed, then select **Continue** to confirm both. The bridge illustration stays clear of the controls and changes to red and gold for Ruby. The theme follows the sign-in tab until an approved member is identified. A saved member theme takes precedence. Returning users can change language below the sign-in form and revisit both preferences from Welcome or Me. Photos are cropped to a square in the client and saved as a small JPEG. Me gives direct access to the student card, app language, alert preferences, profile visibility and help. Settings contains profile visibility, language, chat notification switches, help with personal data, and sign-out confirmation. Muted rooms are excluded from the navigation count.
- Profile setup, profile editing, post drafts and chat use the same on-device photo cropper. Avatars have a circular preview. Post and chat photos start at their original ratio. In chat, confirming an image stages the upload and sending remains a separate action. GIFs bypass cropping.
- The local demo uses a sample image from the previous programme in the club feed. Use synthetic data for all tests. Shared profiles can show an avatar in the directory, direct chats and posts. A hidden profile does not suppress the name on authored messages or posts.
- Schedule combines classes and accepted events. Events manages invitations. Learning gathers materials, attendance, weekly reflection and pre-class questions. The period selector on Agenda filters upcoming, past or all appointments. The preview stores a private draft or submission for each member and completed session in memory.
- **View event** opens a shareable member URL with the event details and RSVP. The listing and detail view read the same member response. Opening the composer from the feed or choosing a photo brings up the audience switch and publish action. The discard prompt protects unsent changes while the composer is open. The feed supports full-size photos, three reactions and comments.

### Staff UI preview

Open [C2T Admin](http://127.0.0.1:8775/admin) with the local mock dev server running. The Thai staff workspace uses Mantine components and a Refine data provider. It is excluded from the production build and disabled when an API base URL is configured or the mock is disabled.

- Start with **งานวันนี้**. Review a session, check the audience and confirm the draft in the member preview. Compare the programme with cohort 02, which has no weekly survey.
- Assign the remaining learner before announcing teams. Review the simulated RM conversation as Wang Li and as a different learner. The preview illustrates visibility rules and is separate from the member app and its existing staff support queue.
- All staff data is synthetic. Changes stay in the tab's session storage for the Bangkok calendar day. **เริ่มเดโมใหม่** resets the selected cohort. Publishing, replies and access changes have no effect on real accounts or notifications. Real staff authentication, authorization and shared storage remain outside this preview.
- Run `npm run review:admin` against the local development server with the same Chromium setup as the other browser checks. Set `SHOT_DIR` to save snapshots outside the repository.

### Try conversations with two accounts

Use separate browser profiles or a regular window and a private window. Sign in with two distinct synthetic contacts and complete each profile. In Chat, start a new conversation with the other account, or open the shared demo group. For the member-care inbox and Help Center queue, sign in as `care@demo.test`.

Open **…** on a conversation or open its settings to pin or unpin it, mute it, or give a direct contact a private nickname. Search accepts either name. **New chat** starts direct conversations. Starting a separate private group is paused. Existing rooms remain accessible to their members. Room preferences last until the preview server restarts.

Use the RM room for general questions. Account and personal data requests at `/support` have a reference number. Both the member view and staff queue refresh automatically. A staff member can mark a request in progress. Closing it is paused until the service records who handled the case and the response.

Conversations use the HTTP API and refresh active data every few seconds. The server owns group and direct conversation history, unread markers, receipt of member-care requests, and message IDs used for retries. The browser keeps unsent text, quoted-message context, and upload state for the active room. The ChinThai Essentials pack is bundled from its [approved Figma artwork](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/?node-id=331-30698).

## Member experience coverage

In a conversation, tap the magnifying glass to search messages in place. Use the arrows to switch matches. **Enter** goes to the previous result and **Shift+Enter** to the next. **×** clears the query. **Cancel** or **Esc** restores the reading position and draft. The [touch and search check](tests/check-chat-ux.cjs) runs in the in-memory preview.

[Member Platform, node 331:28084](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/?node-id=331-28084) guides features and interactions. The C2T portal keeps its own artwork and navigation. The table describes the local preview. It does not imply a visual or interaction test of every frame.

| Figma section | Try in the portal | Preview boundary |
| --- | --- | --- |
| 01 Access and profile setup | `/login`, verification, resume and edit preferences | Synthetic accounts and OTP |
| 02 Home, learning and group | `/home`, `/programme?learning=1`, `/group` | Sample scores and history. The preview assigns Group A within the cohort. Files are sample texts. |
| 03 Chats and member care | `/chats`, search, new conversations, group settings, media and 12 ChinThai Essentials stickers | Polling. Translations cover sample phrases only. |
| 04 Message actions | Tap or hold a message, right-click, or focus its actions with Tab to reply, react, hide or recall | Server keeps per-viewer removal and recall history in memory. |
| 05 Events | `/events`, `/events?create=group` | Optional events allow cancellation. Required events link to RM for attendance problems. Admission passes and check-in are unavailable. |
| 06 Weekly reflection | `/programme/reflection`, single-screen rating and optional comments, draft, submit, read-only answers | Sample deadline seven days after each session. |
| 07 Community feed | `/feed`, post to club or friends, attach a photo, comment, react, edit, delete and report | Reports remain in local server memory. |
| 08 Directory and profiles | `/members`, `/friends`, `/account/edit`, friend requests, remove friend, block, cover and visibility | Profile visibility gates the bio, location and social links. Edit links at `/account/edit#profile-social`. New profiles share their bio, work details, location and links with everyone in their C2T network by default. Existing choices are preserved. Links are omitted from directory lists. Birthday stays private. |
| QR check-in & friends | Home → QR, Me → QR or Members → QR (`/account/qr`) | Check-in needs the [connected workspace](http://127.0.0.1:8788/account/qr). The local mock previews personal codes and friend requests only. Codes are specific to the running service. |
| 09 Student card | Me → Open student card → Show full screen (`/account/card`) | The mock issues a sequential ID in each cohort on first successful onboarding. Numbers reset with the demo server. |
| 10 Settings and updates | `/updates`, `/account/settings`, `/support` | Per-device alert preferences filter in-app updates. No push delivery. |

The [community contract](contracts/community.openapi.yaml) covers group events, posts, feedback and profiles. The [social contract](contracts/social.openapi.yaml) covers member relationships, post edits and reports. The [chat contract](contracts/chat.openapi.yaml) covers private media, chat preferences, groups, deletion and reactions. All are referenced by the main specification.

## Student ID and sharing

- In the preview, Wang Li is the first fixture in cohort 01 and holds `01-0001`. A new enrolment receives the next number. Sign-in, retries and card views never consume a new number. Production needs a persistent registrar-issued sequence with unique constraints per enrolment and per cohort number. Treat the ID as a display value, never as an authentication factor.
- Open **Community → Members → My friends → Wang Li → Open student card**. Only enrolled, confirmed friends can see a shared card. The individual profile returns the display name and student ID. Lists omit the card. Choosing **Me → Profile visibility → Only me**, blocking, or removing the friend prevents subsequent reads. A card that has already been viewed or saved cannot be recalled.
- The [student card](apps/member/src/features/account/components/StudentCard.tsx) uses the same burgundy gradient across all themes, following the [Founding Edition design](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/C2T?node-id=219-33112) and local [Figma linework](apps/member/src/assets/art/founding-guilloche.svg). The face shows the issued student ID. Only cohort 01 carries the Founding Edition label. The name appears separately, including in the full-screen view. The SVG has a nominal 85.6 × 54 mm trim size with editable text. Before making physical cards, confirm the printer's bleed, corner radius, colour separations, minimum line width and variable text proof.

## Mobile web pilot

- **Session recovery** uses a full-screen C2T prompt when a member request returns 401. Signing in with the same approved, onboarded account restores the previous route and filters in the current tab. Reloading clears the return path. Unsaved input is never replayed. The initial session check and programme resources allow 15 seconds per read. Members can retry failed session checks and agenda loads.
- **Home** prioritizes the next commitment, RM chat and the earliest open weekly reflection. The inset appointment card has one action. Modern uses a blue appointment card. Ruby places a roundtable watercolor above the ruby appointment panel on phones and beside it on wide screens. Its [theme illustrations](apps/member/src/appearance/useMemberArt.ts) also appear in Schedule, Events, My group and Chats. On phones, Classic places the illustration above the details and full-width button. On mobile, the shortcuts are Schedule, My group once assigned, Events and Members. The student card, documents, attendance and help are below the appointments. The RM row uses the inbox layout and respects the message preview preference. The portrait from the [Figma Home reference](https://www.figma.com/design/gOROgtgk2LcnC7ZmTJiSrI/C2T?node-id=384-1980) appears only in the local mock. Up to three more classes or invitations appear in chronological order, with the nearest outstanding required activity included if it falls later. In the appointment details, Add to calendar offers a local `.ics` download or opens Google Calendar for confirmation. The portal does not sync calendars.
- **Notifications** opens a mobile sheet or a desktop popover. The bell dot follows unread chats allowed by the member's settings. The preview shows up to two conversations and three open requests. The full list at `/updates` adds scheduled items and the latest document. Viewing the preview keeps messages unread. Opening a conversation marks it read. These are in-app reminders from the current data, with no operating-system push notifications.
- **Schedule** includes classes, required activities even before RSVP, and accepted events. Unanswered optional invitations are at `/events?pending=1`. Long upcoming lists show the next three appointments and everything left today in Bangkok, keeping a single remaining item visible. The expander includes a count of outstanding required RSVPs. Learning places weekly reflections in deadline order. Members can choose a class for a pre-class question or review submitted responses. Separate event and session rating prompts are paused. The before-publication demo withholds class details, files and attendance even via old links.
- **My group** uses published scores from the group endpoint. Three short, distinct leading entries get a podium. Ties use competition ranking (1, 1, 3). The compact view shows the top three plus your group if it ranks lower. Expand the list to see every published score. The demo includes ten groups and the count follows the published list. A missing score publication or group assignment has its own empty state. Demo history is illustrative and activities do not automatically award points.
- **Feed** opens a full-screen mobile post editor, a comment sheet and a zoomable photo viewer. Switching tabs preserves the reading position on Home, Feed, Members and My group. Tap the active tab to return to the top.
- **Chats** lets members swipe left to pin or mute a conversation and hold a message to reply or react. The visible options buttons keep the same actions available without gestures.

[Shared code](apps/member/src/shared/) contains the UI primitives, colour tokens, domain types, agenda selection, inbox filters and feed state with injected API actions. The member layout supplies `MemberUIProvider` from `@tamagui/core`. Keep web routing, scrolling, browser storage, focus, file downloads and pointer gestures in the web layer. Run `npm run typecheck` to check both the portal and the shared folder with an ES2022-only library target and React types.

The web layer uses Konsta iOS-style controls for member actions and section tabs, Motion for the bottom navigation and Vaul for mobile sheets. Keep these web components outside `apps/member/src/shared`. The standalone manifest opens `/home` through the existing session guard, with the original `/login` identifier retained for earlier installs. The app still needs a network connection.

A separate Metro 0.88.2 smoke check bundled the shared controls and logic for React Native 0.89.1 on iOS and Android. Native navigation, platform integrations and on-device UI testing remain future work. The runnable project here is the web portal.

## Source ownership

| Area                                          | Location                                                          |
| --------------------------------------------- | ----------------------------------------------------------------- |
| Route definitions and access boundaries       | `apps/member/src/app/App.tsx`, `apps/member/src/state/session.tsx`                            |
| Shared member shell and responsive navigation | `apps/member/src/app/layout/MemberPortalLayout.tsx`                    |
| Access, onboarding and member features        | [Access](apps/member/src/features/access/), [setup](apps/member/src/features/onboarding/), [all features](apps/member/src/features/) |
| Inbox, conversation and composer              | `apps/member/src/features/chat/`                                            |
| Member-care requests                          | `apps/member/src/features/support/`, `apps/member/server/supportMock.mjs`                    |
| HTTP clients and shared response types        | `apps/member/src/api/access.ts`, `apps/member/src/api/portal.ts`, `apps/member/src/api/types.ts`      |
| Shared controls, theme and translations       | `apps/member/src/components/ui/`, `apps/member/src/styles/`, `apps/member/src/i18n/`                  |
| API contracts and Vite preview fixtures       | `contracts/`, `apps/member/server/`                                           |

## Profile setup and data use

Profile → Work → Interests → Review. Empty optional sections have one skip action. With details entered, members can continue or clear the section. The setup indicates draft status and lets members retry after a failed save. Older links and paused drafts for `privacy` resume at Review with the existing visibility setting. New profiles start visible to approved members in the C2T network. Members can hide their profile at Review or under Me → Profile visibility. Bio and work, social links and location each have a separate audience (Everyone, Friends or Only me). Hiding the profile keeps these choices for when the member shows it again. Members of the same cohort can still find a name to initiate a chat. This setting controls visibility, independently of draft storage and any permission for further use.

The sign-in and basic profile screens open a summary before the OTP request and profile entry. It is a preview, not an approved privacy notice. Configure `VITE_PRIVACY_NOTICE_URL` with the approved HTTPS notice URL for the full text. Before using real records, verify the controller and contact details, purposes and applicable legal bases, required and optional fields, retention periods, recipients and rights channels. Review any separate consents independently. See [Thailand’s Personal Data Protection Act, sections 19 and 22–24](https://www.nso.go.th/nsoweb/storage/contents_detail/2023/20230303151816_15280.pdf#page=1).

### Contact before sign-in

Configure public help channels with `VITE_LOGIN_HELP_URL` (HTTPS), `VITE_LOGIN_HELP_EMAIL` or `VITE_LOGIN_HELP_PHONE`. These values are public in the web build. When none are configured the preview provides text to copy to the person who issued the invitation. Confirm the receiving team and approved privacy notice before collecting real data.

## Backend integration

**Coordinated member client and API update**. Each tab binds `profile.enrollmentId` from the verified sign-in or `GET /api/v1/session` response to the displayed enrollment. Send it in `X-C2T-Enrollment` on protected Nest member requests, including the *current* enrollment when switching cohorts. The server still derives access from its authenticated session. A missing header on an enrollment write or a mismatched header returns HTTP 409 with `ENROLLMENT_CHANGED`. Keep the draft and return to the displayed cohort in the other tab before resubmitting. Fetching a fresh ID just before retry could silently send a draft to another cohort. Update older clients together with this API. Login, session discovery, staff routes and the separate Office review context use their existing contracts.

**Recovering a support submission**. The member app stores the sender’s unconfirmed input and a UUID in the current tab, partitioned by member, enrollment and action. A follow-up is additionally scoped to the ticket. Reload and manual retry first check the member’s requests for `clientRequestId` or a member message’s `clientMessageId`. An existing receipt confirms delivery. Otherwise the member can edit or explicitly retry. The app keeps the ID for unchanged input, clears confirmed records, and clears pending data on sign-out. It stops before sending when it cannot persist the ID. Recovery covers reload in the same tab only. Separate tabs, devices, cleared storage and clients omitting retry IDs cannot rely on the same recovery record.

[The OpenAPI entry point](contracts/openapi.yaml) describes the Portal-facing HTTP contract. [Access and onboarding](contracts/access.openapi.yaml) defines the sign-in, resume and completion payloads. UI routes use the same HTTP client in both preview and connected modes.

- Default calls go to `/api/v1` on the same origin. Set `VITE_API_BASE_URL` to a custom base including its API prefix. The client sends credentials with requests.
- With no configured API base, the Vite development server can serve the sample endpoints. Set `VITE_ENABLE_MOCK_API=false` to disable them for a same-origin upstream. A configured API base disables the fixture middleware. For static hosting, route Portal URLs to `index.html` and forward same-origin API traffic to the upstream service.
- Staging acceptance requires the real session and OTP provider, backend checks for membership and conversation/document access, and tests with approved and unauthorized accounts. Preview data and the demo OTP are for local testing.
- Profiles retain a private date-only birthday field. The directory response includes only member-facing information according to profile visibility.
- The local preview uses an in-memory server datastore for conversations, uploads, Feed, RSVP, and help tickets. Production requires the upstream API to supply durable storage, a verified staff role, persistent attachment storage, and authorization for each room and member operation. The Portal currently refreshes chats by polling rather than push delivery.

## Verification

```sh
npm run format:check
npm run lint
npm run typecheck
npm run build
npm run test:built-connected
npm run test:service-regressions
npm run test:contract
npm run test:apps
npm run test:api
npm run test:sqlite
npm run test:operations
npm run review:mobile
```

The lint command runs the [import boundary cases](tests/check-architecture.mjs) before checking the applications. Run `npm run test:architecture` for those cases alone. See [the architecture guide](ARCHITECTURE.md) for the feature map and cross-app verification.

The [mobile review script](scripts/review-mobile.mjs) starts an independent loopback Vite server with the in-memory mock API, runs both Playwright suites, writes screenshots to a temporary directory and closes the server. It refuses a configured remote API. Set `CHROME_PATH` for an installed Chrome or use the Chromium version installed for Playwright. Set `SHOT_DIR` to keep images in a specific review directory outside the repo.

During profile setup the header focuses on navigation and progress. The form autosaves as you go. On the next sign-in, a saved draft past the first step or an explicitly paused draft offers to resume. Welcome offers a separate sign-out action with a save confirmation. On the first step members can optionally add a phone number, email, LINE ID and WeChat ID. Review shows the supplied values and a shortcut to edit them. After completion, use Me → Edit profile to update or clear individual fields. These contact details are private to the member across cohorts and never replace the sign-in identifier.

[Setup checks](tests/check-flow.cjs) cover separate language and theme screens, back navigation, artwork placement in portrait and landscape, validation, draft recovery and editing from Review. [SQLite checks](tests/check-sqlite.cjs) cover persistence. [Viewer checks](tests/check-qr.cjs) verify that the directory and member profile exclude private channels even for a friend.

When changing member themes, run `review:mobile` and `test:sqlite` with separate screenshot directories. [Appearance checks](tests/check-appearance.cjs) cover account isolation, a chat draft in another tab, invalid preferences and blocked writes. [SQLite checks](tests/check-sqlite.cjs) follow the same member across cohorts. After reload, wait for the selected radio and fonts before comparing `member-ruby.png` and `member-classic.png` with the Modern preview. The page can apply a theme while the settings screen is still loading. Compare `home-ruby.png` and `home-ruby-wide.png` after the layout settles. Verify that all five images decode and that the date, title and primary action stay clear of the artwork.

For an existing disposable local mock, `npm run test:browser` runs the same checks against `PREVIEW_URL` (default port 8775). These checks write synthetic accounts, chat messages, posts and RSVPs. Keep them off shared or production data.
