# StudyHub · Campus OS for JUET Guna

[Open StudyHub](https://omraj-1405.github.io/StudyHub/) · [Source](https://github.com/Omraj-1405/StudyHub)

An independent dashboard for students at Jaypee University of Engineering & Technology, Guna. The web app uses HTML, CSS and vanilla JavaScript. GitHub Pages serves the interface and Firebase provides email sign-in and a shared Realtime Database. No build step is required.

## Join the live campus

1. Open the site and choose **Sign in → Create account**. On a phone you can also use the dashboard’s **Local demo** button.
2. Enter a display name, email and password of at least eight characters.
3. Open the verification link in your inbox, then choose **I’ve verified my email** in the original tab. You can also return to the site and sign in again.
4. Open **Profile & Socials → Edit Profile & Links**. Enter your branch, year and any profile links you want to share.
5. Use **Account & sync → Sign out** on shared devices. **Forgot password?** sends a Firebase reset link.

The live directory starts empty and grows with verified accounts. **Live** indicates a connected session. Keep the tab open while it says **Saving…** or **Reconnecting**. Before leaving, make sure the status has returned to **Live**.

## Staying signed in

After signing in once on this release, close and reopen the site or the installed app in the same browser profile. StudyHub waits for Firebase to validate a returning account before showing private data. The small `studyhub.session.v1` record stores an active ID, sign-in hint, name, branch and year. The Firebase SDK manages the credential separately. Modifying that record cannot grant access.

Use **Account & sync → Sign out** when you are done on a shared device. Other open tabs in the same profile receive the change. Clearing site data, ending a private browsing session, switching browsers, an expired or revoked account, or a storage restriction may require a new sign-in. If the old tab-only session has already closed, sign in once more after upgrading.

On launch the app asks supported browsers for durable storage. Browsers may decline. Firefox users can request it from **Permissions & Privacy**. During a network outage, wait for reconnection or choose **Open local demo** without deleting the remembered account. Offline use is limited to the local workspace.

## Demo and local development

Open `index.html` directly, or use VS Code Live Server on localhost for service workers and media permissions. Sample profiles, posts, roll numbers, meal plans and coursework illustrate the app. The default demo student is Om Singh. This project is independent of the university. Sample links and names are illustrative and do not verify an identity.

The local demo uses `studyhub.juet.v1` and `studyhub.juet.v1.views` in localStorage. Earlier data under `studyhub_juet_guna_os_v5` can be imported automatically on the same origin. Demo account switching uses a simulated six-digit code. **Reset Demo Data** asks before restoring samples. Live sign-in starts a separate workspace and leaves existing demo entries on their original browser and origin.

## Features

| View | What you can do |
| --- | --- |
| Dashboard | Check attendance, CGPA, pending labs, friends and posts. Jump to an upcoming event or a trending thread. |
| Campus Feed | Post text, code, a captured or uploaded image, or a recorded voice note. Filter by friends or bookmarks. Like, repost, comment, copy links and delete your own posts. |
| Friends & Directory | Search by name, branch, year or skill. Add or remove friends, open a student profile and check the contributor ranking. |
| Discussions | Sort five topic channels by Hot, New or Top. Post threads with flair, bold text and code. Vote on threads and replies, nest replies and collapse branches. |
| Notes & PYQs Vault | Filter by subject or resource type. Import text or Markdown, save URLs, read notes, upvote, bookmark and download study text with its source link. |
| Lab Submissions & Viva Flashcards | Add labs, preview highlighted source, track completion, flip and shuffle cards, and write your own questions. |
| Study Calendar | Move between months, select a day and add or delete colour-coded events. |
| CGPA & 75% Attendance Calculator | Enter credits and grade points, include previous semesters, track held and attended classes, and see how many classes you may miss or need to attend. |
| Lost & Found | Add reports with photos, optional voice notes and contact information, search by location or item and mark reports resolved. |
| Annapurna Mess Menu & Live Poll | View all four meals for each day. Vote for a dessert, switch your choice or tap again to withdraw. |
| Profile & Socials | Edit your digital ID, photo, bio and seven social links. Sign in to a verified account, switch demo accounts, manage device permissions, change themes and restore the demo. |

## Camera, voice and permissions

- In **Campus Feed** or **Lost & Found → Report Item**, select **Take Photo**. The camera starts with a rear-facing preference. **Flip Camera** requests the other side if available. Capture a frame, retake it or use the photo. The underlying form stays open. The separate device camera / file picker works when live capture is unavailable.
- Photos are scaled to a maximum of 800 pixels on either side and encoded as JPEG at quality 0.7. Student avatars use a 384 pixel limit.
- Select **Record Voice Note**, then **Stop**. Listen to the preview or clear it before submitting. Recording stops after 60 seconds or when the size limit is reached. Published voice notes use your browser’s recording format. Playback depends on codec support.
- Open the shield icon in the top bar or visit **Profile & Socials → Permissions & Privacy**. The panel checks the status without prompting. Checking camera or microphone access briefly opens and releases that device. Notification permission and test delivery are separate actions.
- Use HTTPS or localhost for device access, service workers, storage persistence and notifications. If access is denied, open the site controls next to the address bar and check the browser and operating system permissions. Ordinary uploads use the standard file picker.
- Persistent storage is a browser decision. The usage estimate covers this site's storage, including caches. It does not increase the separate localStorage quota. A full storage warning leaves the previous saved data intact.

## Live data and privacy

| Area | Access |
| --- | --- |
| Public repository | Application code, Firebase web configuration, rules, tests, artwork and sample data |
| Shared campus | Any account that verifies an email address can view the shared directory, friend counts, posts, reactions, replies, resources, poll votes, reports and attached media. The app does not check JUET enrolment. |
| Personal workspace | Only the owning student account can read and change its roll number, friend list, bookmarks, courses, attendance, calendar, lab checklist, custom flashcards and theme. Project administrators can manage the database through Firebase. |
| Authentication | Firebase handles passwords and email verification. Firebase keeps the renewable session in browser local storage with IndexedDB as a durable fallback. It does not write email addresses or passwords to the shared directory. |

Students can only write inside their own user ID. A reply or vote on somebody else’s post is stored under the responding student. The client derives authorship from the path, recomputes counts and validates external links. Accounts can choose their own display names. Share only contact details, photos and recordings that you intend other users to see. External images load from their source sites. Deleting a post hides its conversation. Other users’ reply records can remain in their own database branches.

The service worker caches the 15 application resources for offline use. Firebase data and credentials are excluded from the cache. Sign-in and remote sync require an internet connection. Users editing the same private workspace on two devices should let each save finish before editing from the other device. The latest write to a private workspace replaces its previous version.

### Free-plan limits

The deployed instance uses the Spark plan in Singapore. It is suitable for small groups. Firebase documents a limit of [100 simultaneous database connections on Spark](https://firebase.google.com/docs/database/usage/limits). This version reads the shared campus collection for each verified session. Check [usage](https://console.firebase.google.com/project/studyhub-campus-os/usage) as media and membership grow. Large deployments will need paginated queries and separate media storage.

Photos and voice recordings are embedded in the corresponding database entries. The app checks encoded sizes before writing. Each post or report has a 950,000-character limit. A profile has a 240,000-character limit and the personal workspace has a 750,000-character limit. Notes accept up to 60 KB of text or Markdown. Shorten long recordings or use a smaller image if an attachment exceeds the limit.

## Calculator conventions

The semester average is the sum of each course's credits times its grade points, divided by the total current credits. The cumulative average includes prior credits weighted by the prior CGPA. Use grade points between 0 and 10. A zero-credit course contributes only to attendance.

Attendance uses total classes attended divided by total classes held. Each course also has its own result. With A attended out of T held, the minimum consecutive classes needed below 75% is `3T − 4A`. At or above 75%, the number you can miss is `floor((4A − 3T) / 3)`. The decision uses exact counts before rounding the displayed percentage.

## Deploy to GitHub Pages

1. Put all files at the root of a GitHub repository, including the `assets` folder. Push to `main`.
2. For an independent deployment, create a Firebase project and register a web app. Choose **Authentication → Sign-in method → Email/Password**. Enable email and password sign-in. Add your exact Pages hostname to **Authentication → Settings → Authorised domains**.
3. Create a Realtime Database in locked mode. Paste `database.rules.json` into **Realtime Database → Rules**, review the rules and publish. Alternatively use the Firebase CLI with `firebase deploy --only database --project YOUR_PROJECT_ID`. Keep the top-level read and write denials in place.
4. In `cloud.js`, set `config` to the new Firebase web app settings and `actions.url` to the full HTTPS Pages URL including the repository path. Update the links in this README. Never commit service-account keys or admin credentials. The [Firebase web configuration](https://firebase.google.com/docs/projects/api-keys) is public by design.
5. In GitHub, choose **Settings → Pages → Deploy from a branch → main → / (root) → Save**. Wait for the Pages workflow to succeed, then open **Visit site**.
6. Run `node sync-test.cjs` with a current Node.js release for a local two-client simulation including cold starts, offline recovery, malformed data and sign-out. It uses built-in modules only. Use the Firebase Rules Playground for access tests. Validate the verification email and real hardware permissions separately. Bump `VERSION` in `sw.js` on future releases.

## Repository contents

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `icons.js` | Shell, responsive layout, themes and icon library |
| `app.js`, `data.js`, `compat.js` | Views, controls, demo records and local migration |
| `media.js` | Camera, recorder, previews, permissions and notifications |
| `cloud.js`, `campus-data.js` | Firebase sign-in, realtime updates and public/private data mapping |
| `database.rules.json`, `firebase.json` | Published database policy and CLI configuration |
| `manifest.json`, `sw.js` | Installation and offline cache |
| `assets/` | `campus.svg`, `mark.svg`, `icon-192.png`, `icon-512.png`, `README.md` |
| `sync-test.cjs`, `README.md` | Two-client test and setup guide |
