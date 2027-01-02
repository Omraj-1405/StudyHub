# StudyHub · Campus OS for JUET Guna

[Open StudyHub](https://omraj-1405.github.io/StudyHub/) · [Source](https://github.com/Omraj-1405/StudyHub)

An independent dashboard for students at Jaypee University of Engineering & Technology, Guna. The web app uses HTML, CSS and vanilla JavaScript. GitHub Pages serves the interface and Firebase provides email sign-in and Cloud Firestore for campus activity and Realtime Database for personal study data. No build step is required.

## Join the live campus

1. Open the site and choose **Sign in → Create account**. On a phone you can also use the dashboard’s **Local demo** button.
2. Enter a display name, a 10-digit Indian mobile number, email and password of at least eight characters.
3. Open the verification link in your inbox, then choose **I’ve verified my email** in the original tab. You can also return to the site and sign in again.
4. Select your branch, year and semester. Pick any known electives and press **Save semester**. Open **Profile & Socials** to edit your bio, photo or social links.
5. Use **Account & sync → Sign out** on shared devices. **Forgot password?** sends a Firebase reset link.

Existing accounts keep their email login. The first time you open the upgraded version, complete your profile with your mobile number. The app validates its format and reserves one number per active account. There is no SMS verification. If you switch browsers while confirming your email, you may need to enter the number again.

**Live** indicates a connected account. Keep the tab open while it says **Saving…** or **Reconnecting**.

## Personal semester

After profile completion, students choose one of the two semesters for their year. StudyHub remembers the selection for that account. Use **Change semester** on the dashboard, profile or academic pages. **Open earlier records** preserves access to work entered before semester setup. Personal calendar events remain visible across semesters.

The CSE curriculum follows the eight semester tables in the supplied JUET document `CourseCurriculumBT_CSE.pdf` (pages 1–4). The elective lists are on pages 4–5. The source PDF is not included in the repository.

| Year | Semester | Credits | Semester | Credits |
| --- | --- | --- | --- | --- |
| 1 | 1 | 19.5 | 2 | 22.5 |
| 2 | 3 | 20 | 4 | 21 |
| 3 | 5 | 26 | 6 | 18 |
| 4 | 7 | 16 | 8 | 17 |

The programme totals 160 credits across 66 entries, including the non-credit rows. Open electives have free-text titles because the PDF has no named open-elective list. Check with your department to confirm which electives are running. CS319 retains the title “Login in Computer Science” as printed.

When the course descriptions differ, the table code is primary. The command palette recognises MA105 for MA104, EC203 for EC201, ME203 for ME202 and CI204 for CS204. Use Ctrl+K or Cmd+K to find an active course and open its resources. **All semesters** is available in the vault for browsing other terms. Assignments, flashcards, academic events, attendance and grades are separate per term. No exam dates are assumed.

A creator's first online visit imports the eight CSE documents into Firestore. Each transaction upgrades only missing or unchanged sample documents, preserving previously edited records. **Creator panel → Add/Edit Subject** manages the catalogue independently of personal semester settings. Semester selections, elective choices and grades sync through the student's private Realtime Database record. Shared resources carry a semester tag. Older notes can still match by course name or alias.

## Staying signed in

After signing in once on this release, close and reopen the site or the installed app in the same browser profile. StudyHub waits for Firebase to validate a returning account before showing private data. The small `studyhub.session.v1` record stores an active ID, sign-in hint, name, branch and year. The Firebase SDK manages the credential separately. Modifying that record cannot grant access.

Use **Account & sync → Sign out** when you are done on a shared device. Other open tabs in the same profile receive the change. Clearing site data, ending a private browsing session, switching browsers, an expired or revoked account, or a storage restriction may require a new sign-in. If the old tab-only session has already closed, sign in once more after upgrading.

On launch the app asks supported browsers for durable storage. Browsers may decline. Firefox users can request it from **Permissions & Privacy**. During a network outage, wait for reconnection or choose **Open local demo** without deleting the remembered account. Offline use is limited to the local workspace.

## Account settings and Your Activity

Open [Profile & Socials](https://omraj-1405.github.io/StudyHub/#profile) or the profile menu in the header.

- **Edit Profile & Links** updates the display name, photo, bio and social links. The optional directory handle accepts 3–24 letters, digits or underscores, starting with a letter. Capitalization and an initial @ are ignored. The name also syncs to Firebase Authentication. If that update fails, save the form again.
- **Security & Password** asks for the current password and a matching new password of at least six characters. Firebase checks the current credentials immediately before the change. Google-managed accounts link to Google Account settings. Demo accounts have no Firebase password.
- **Forgot Password?** is available on the sign-in screen and in Security. A signed-in student receives the link at their registered address. The confirmation is the same for unknown addresses. Check the inbox and spam folder.
- [**Your Activity**](https://omraj-1405.github.io/StudyHub/#profile/activity) includes **Likes** (hearts and discussion upvotes), **Comments**, **Saved** (including materials and PYQs) and **My Posts** (including discussions, hosted rides, ride requests and listings). Select a row to open its source. Removing a heart leaves a repost intact. Deleting a comment leaves replies by others in the discussion.
- New actions use timestamps. Older likes and bookmarks without a known action time show **Earlier**. Use **Check earlier activity** to scan your previous records in small batches. The app checks access to private originals before opening them.
- Publish `firestore.rules` before the app files. The `usernames/{handle}` reservation and directory handle are transactionally linked. An account can only create a reservation for itself. Changing or clearing a handle releases it. Account deletion cleans up reservations and history.
- Each student can read only their own `users/{uid}/activity` references. Updates to likes, comments and published content include the reference in the same Firestore batch. Personal bookmarks use the existing private Realtime Database workspace. Rides and listings reuse their existing records. Each history or seller query requests at most 20 documents. Opening a specific item can require additional reads. No history listener, analytics, profile-visit log or paid storage is needed.

## Demo and local development

Open `index.html` directly, or use VS Code Live Server on localhost for service workers and media permissions. Sample profiles, posts, roll numbers, meal plans and coursework illustrate the app. The default demo student is Om Singh. This project is independent of the university. Sample links and names are illustrative and do not verify an identity.

The local demo uses `studyhub.juet.v1` and `studyhub.juet.v1.views` in localStorage. Earlier data under `studyhub_juet_guna_os_v5` can be imported automatically on the same origin. Demo account switching uses a simulated six-digit code. **Reset Demo Data** asks before restoring samples. Live sign-in starts a separate workspace and leaves existing demo entries on their original browser and origin.

## Features

| View | What you can do |
| --- | --- |
| Dashboard | Check attendance, CGPA, pending labs, friends and posts. Jump to an upcoming event or a trending thread. |
| Campus Feed | Post text, a direct video or website link, code, a captured or uploaded image, or a recorded voice note. Sort by For You, Latest or Friends and return to Bookmarks. Like, repost, comment, copy links and edit or delete your own posts and comments. |
| Friends & Directory | Search by name, branch, year or skill. Review Incoming Requests, Sent and Friends, accept or decline requests, cancel pending invitations, remove friends and check the leaderboard. |
| Messages | Chat with accepted friends, see unread counts, send photos or voice notes, and block or report accounts. |
| Discussions | Use For You, Latest, Friends, Top or saved threads across five topic channels. Post threads with flair, bold text and code. Vote on threads and replies, nest replies and collapse branches. |
| Notes & PYQs Vault | Filter by uploader, subject, type or semester. Publish PDFs, slides, notes and links. Share, download, upvote and bookmark materials. |
| Lab Submissions & Viva Flashcards | Add labs, preview highlighted source, track completion, flip and shuffle cards, and write your own questions. |
| Study Calendar | Move between months, select a day and add or delete colour-coded events. |
| CGPA & 75% Attendance Calculator | Enter credits and grade points, include previous semesters, track held and attended classes, and see how many classes you may miss or need to attend. |
| Lost & Found | Add reports with photos, optional voice notes and contact information, search by location or item and mark reports resolved. |
| Marketplace (Buy & Sell) | Search by item, category or seller. Sort by price, list items, contact sellers and manage sales. |
| Gate & Ride Share | Post a destination, meeting note, departure in IST and seats. Request to join, manage requests, mark a ride full or completed, or reopen it. |
| Annapurna Mess Menu & Live Poll | View four meals per day, vote for a dessert and call nearby food outlets. Call to confirm hours and delivery. |
| Profile & Socials | Edit your digital ID, reserve a handle, crop a photo, update your password, review activity and set social links. Select System, Dark or Light for this device, change privacy and manage permissions. |

The verified Creator panel appears in **Profile & Socials**. Choose a branch, year and semester before opening **Add/Edit Subject**. Update the selected weekday under **Annapurna → Edit menu** and manage phone entries in **Nearby Food & Restaurant Numbers**. The initial meals and branches other than CSE are editable examples. The two initial restaurant numbers come from public business listings.

## Campus Feed and Discussions

- **For You** starts with the newest 25 candidates. The browser ranks them by `(likes + 3 * comments + 4 * saves + (isFriend ? 5 : 0)) / (hoursAgo + 2) ** 1.5`. Discussions use nonnegative net votes for likes and include nested replies. The app breaks runs of the same author or category after two cards when there is a suitable alternative in the same group.
- **Latest** is chronological. **Friends** includes accepted friends only. **Bookmarks** retrieves older saved posts and discussions on demand. Discussion channels also support **Top** by vote score.
- Opening or interacting with a card, or keeping it in view for 1.4 seconds, marks it as seen. Each account keeps its 100 most recently seen IDs on this device. On reload or refresh, For You places these after unseen cards. A vote or a reply leaves the current reading order in place.
- Tap **Refresh** to check the latest page. Returning to a visible feed or discussion after at least five minutes away also checks for updates. **Show new posts** or **Show new threads** reveals the staged page without a second fetch. There is no timer or live subscription for posts or threads.
- Each page query is limited to 25 documents. Loading authorized post bodies, reactions and anonymous bookmark totals uses additional reads. Scores reflect loaded activity. Select **Load more replies & reactions** for the next batch on busy pages. Saved items and direct links can load older records independently.
- Deploy the matching Firestore rules before the new app files. `feedIndex` contains only a post ID, author UID and creation time visible to campus members. The protected wall still controls access to the post itself. Each signed-in account indexes its own previous posts, threads and interactions once on its next visit. Anonymous save counts start with this version. Personal bookmark lists remain private.
- Run `node feed-test.cjs` to check ordering, history isolation, scroll anchoring and the five-minute boundary. `node sync-test.cjs` also covers pagination, visibility changes to private profiles, older bookmarks and overflow replies.

## Shared study materials

Choose **Notes & PYQs Vault → Upload/Add Resource**. Attach one PDF, PPT or PPTX up to 6 MiB, import TXT or Markdown up to 60 KB, paste a link, or write study text. For larger files, paste a share link whose permissions allow the intended students to open it.

- All members with verified email and completed accounts can open shared materials, including those from private accounts and students outside their friend lists. Publishing a resource shares the uploader’s name. Private profile details and feed posts keep their existing visibility.
- Use **All semesters** to browse other terms. **Uploaded by** filters by a specific account. Search also matches the uploader and file name. Share copies a link that opens the material in StudyHub.
- Students can publish without approval. The uploader and verified Creator can remove a material after confirmation. Removal deletes the stored file. Copies already downloaded or hosted by other sites are outside StudyHub.
- Only the catalogue and file metadata sync with the campus stream. Binary files are stored in up to eight 768 KiB documents under the material's `parts` subcollection and fetched on demand. Each upload and each removal uses an atomic Firestore batch. Storage, write and download quotas still apply. No Cloud Storage bucket or billing change is required. The demo keeps attachments in IndexedDB on this browser.
- Extension, size and basic format checks reject obvious mismatches. These checks cannot detect all malicious files. Only open trusted documents and keep macros disabled.

## Links and videos

In **Campus Feed**, paste the direct link in **Share a link** or include it in the post. A link can be the entire post. Instagram Reels and YouTube links keep the video path, parameters and fragment. The destination may require a separate sign-in.

StudyHub checks links locally when saving and rendering. It blocks known adult-site names, explicit URL patterns, unsafe schemes, numeric IP addresses and common anonymous shorteners. Firestore also checks common adult hosts on shared content. This is a best-effort filter. It cannot inspect remote pages, every redirect, links inside binary files or the content of individual videos.

## Friend messages

1. Open [Messages](https://omraj-1405.github.io/StudyHub/#messages) or tap the bell at the top of the app. Sign in and accept a request in **Friends & Directory**. You can also start a chat from a friend's profile.
2. Choose a name. Send text, use **Photo** to take or upload a picture, or record and preview a voice note. Pictures are compressed to JPEG under 200 KB. Recording stops after one minute or sooner if the file grows too large. The sender can delete a message for both people.
3. The bell counts unread messages. A check mark indicates sent, and two checks indicate the other person viewed the message. The online dot is approximate. A visible session checks in every 90 seconds and the dot goes out after 135 seconds without an update.
4. Select **Enable message alerts** on each device where you want push notifications. A five-minute job groups unread messages into a generic alert. Phone settings, browser support and connectivity affect delivery. Calendar reminders have a separate switch. Signing out unregisters both on that device.
5. **Block user** ends the friendship and prevents new messages, including seller and ride chats. Unblock from **Messages → Blocked**, then accept a new friend request to chat again. **Report user** sends the account IDs, reason and time to **Admin → Moderation → Chat reports**. The owner can review and resolve reports there.

### How messages stay private

- Firestore checks the two participants, current friendship, both block directions and the server timestamp on each message read. The app fetches up to 20 message bodies at a time for the open conversation. It hides messages after 24 hours. The scheduled cleanup reclaims storage later, normally every six hours.
- `directIndex` contains participant IDs and sent/read timestamps. `directMessages` holds text and media. The sender creates and deletes the two documents together. Only the recipient can set the read time. The worker reads routing metadata to notify opted-in devices and timestamps to find expired messages. The other collections are `dmPresence`, `chatBlocks` and `chatReports`.
- The admin panel has no access to conversation content. Firebase project operators with privileged console access can still read data in the database. This feature does not provide end-to-end encryption. The local demo shares its data within one browser, so use fictional messages there.

### Deployment and testing

Publish `firestore.rules` first. Update **Code.gs** in the existing private Apps Script project from `scheduler.gs` and retain the single **studyHubTick** trigger. For a new project, follow [the scheduler setup](#semester-events-feedback-and-expiring-content). Deploy the site and reload the PWA.

Use two test accounts in different browsers. Check that a pending request cannot start a conversation. Accept it, send a message with a photo and voice note, then open the recipient's unread tab. Verify the receipt, sender deletion, blocking, report resolution and 24-hour cutoff. Try a third account to verify access denial. To test push, opt in on the second device and leave a new message unread through the next timer run.

## Campus marketplace

Open **Marketplace (Buy & Sell)** from the sidebar, dashboard or search. **List an Item to Sell** accepts a title, category, price in whole rupees, condition, description and optional photo. The browser resizes the image and reduces JPEG quality and dimensions until its full encoded URL fits in 120,000 bytes. No storage bucket is used.

- **Contact Seller** opens a private conversation. The buyer sends the first message. Open **Buy & Sell → Messages** to reply. Arrange a pickup in a public place and inspect the item before paying. StudyHub does not process payment.
- Listings show the seller’s directory name, branch and year, even when their profile is private. Sharing a phone number is off by default. Enabling it publishes the linked number on the listing to verified campus members. The linked number is not SMS-verified. Edit the listing to turn sharing off.
- Open **My Listings** to edit, mark sold, relist or delete. Sold and flagged items leave Browse and any shared number is cleared. A conversation for an inactive item becomes read-only. Deleting an account also removes its listings and conversations.
- The owner can moderate other listings. The Creator view in the student app also offers **Review** when that account has owner access.
- The local demo has three example listings. Switch demo students to test replies on the same browser. Sign in for shared listings.

## Camera, voice and permissions

- In **Edit Profile & Links**, choose a photo from your gallery or use the front camera. Drag to position it, adjust zoom, choose **Use photo** and save the profile. The crop is a 256 × 256 JPEG under 120 KB.
- In **Campus Feed** or **Lost & Found → Report Item**, select **Take Photo**. The camera starts with a rear-facing preference. **Flip Camera** requests the other side if available. Capture a frame, retake it or use the photo. The underlying form stays open. The separate device camera / file picker works when live capture is unavailable.
- Photos are scaled to a maximum of 800 pixels on either side and encoded as JPEG at quality 0.7. Student avatars use a 384 pixel limit.
- Select **Record Voice Note**, then **Stop**. Listen to the preview or clear it before submitting. Recording stops after 60 seconds or when the size limit is reached. Published voice notes use your browser’s recording format. Playback depends on codec support.
- Open the shield icon in the top bar or visit **Profile & Socials → Permissions & Privacy**. The panel checks the status without prompting. Checking camera or microphone access briefly opens and releases that device. Notification permission and test delivery are separate actions.
- Use HTTPS or localhost for device access, service workers, storage persistence and notifications. If access is denied, open the site controls next to the address bar and check the browser and operating system permissions. Ordinary uploads use the standard file picker.
- Persistent storage is a browser decision. The usage estimate covers this site's storage, including caches. It does not increase the separate localStorage quota. A full storage warning leaves the previous saved data intact.

## StudyHub Admin

Open [StudyHub Admin](https://omraj-1405.github.io/StudyHub/admin.html) in a modern browser. Use an existing verified email/password account. The student Creator panel also links here. The admin page uses its own named Firebase app with browser-local sign-in persistence. Signing out of one interface leaves the other signed in. Sign out of both on a shared device.

The page source and web configuration are public. Firestore checks the signed-in UID for every protected operation. Never put a service account, password or secret in this repository. All Pages projects on the same host share an origin, so host only trusted code there. For stronger browser isolation serve the admin file on a separate trusted origin registered with Firebase.

| Firestore role | Access |
| --- | --- |
| `admins/{uid}` with string `role` set to `owner` | Monitor counts, edit menus, food contacts and subjects, search accounts, review listings and feed posts including private posts, remove listings and posts. |
| `admins/{uid}` with string `role` set to `editor` | Edit the weekly menu, restaurant directory and semester catalogue. No owner directory or moderation rights. |
| Missing or unrecognized role | The admin page signs the account out. Normal student access is unchanged. |

Use Firebase Console with a trusted project administrator to manage roles. Verify the correct account UID in Authentication before creating the document. Helpers use their own verified accounts. Remove their role document to revoke access. No client can create, list or change role documents. The student-facing Creator badge is still controlled through `users/{uid}.isCreator` and alone cannot open the admin panel.

- **Overview** counts completed Firestore profiles, actual posts, all listings, rides and subject entries per semester. A repeated course counts in each term where it appears. Approximate storage includes the loaded document data, avatars, listing images and declared sizes of Vault files. It excludes indexes, unmonitored documents, private chat and Realtime Database. Use Firebase Console for actual usage. Daily quotas on the panel are reference totals. Live listeners consume reads, especially on first load. Close the panel when finished.
- **Annapurna** publishes all four meals for a weekday at once. Add one dish per line. Food contacts use a public Indian mobile number, category and optional location. **Subjects** preserves course IDs, credits, elective options and notes links. Editors check for concurrent changes before saving.
- **Users** loads account details only while the owner is on this tab. Earlier profiles acquire their verified email the next time they connect to the updated student app. Incomplete Auth-only accounts remain in Firebase Authentication.
- **Moderation** requires a confirmation before deleting a post or listing. Deletion does not grant access to private conversations, alter grades or remove accounts. The dashboard never offers controls to assign administrator access.

For local testing serve the repository over localhost. Run `node admin-test.cjs` to check the isolated authentication flow and simulated records. When editing the admin inline script, use `node admin-test.cjs --hash` and replace its SHA-256 value in the page content security policy. This keeps the single-file page free from inline event handlers.

## Semester events, feedback and expiring content

StudyHub stays on Firebase Spark. The student app keeps its existing static modules and Firebase login. The new scheduler is a private Google Apps Script that runs separately from the website. Students never run the scheduler.

### Setup in order

1. In Firebase Console → Authentication, check the owner's verified email and UID. In Firestore, keep exactly one `admins/{uid}` document with the string field `role` equal to `owner`. Only that role manages events, feedback and moderation. The existing editor role only manages the menu and subjects. A student badge grants no new access.
2. Publish `firestore.rules` in Firestore → Rules. Keep the existing Realtime Database rules for personal data. Deploy the whole site together. After an upgrade, refresh old tabs. Earlier versions cannot create records missing the server timestamp.
3. Under Project settings → Cloud Messaging, enable the HTTP v1 API and use the project's Web Push key pair. The public key in `campus-store.js` is for this project. For a different Firebase project, replace both web configurations and this public key, then change PROJECT in `scheduler.gs`. Keep private keys out of GitHub.
4. Create a standalone private project at [Google Apps Script](https://script.google.com/). Copy `scheduler.gs` into Code.gs. In Project settings enable the manifest, then copy `appsscript.json` into that file. Save. Run **installStudyHub** as the Firebase project owner and review the requested permissions. The script checks Firestore and validates a test message without delivering it. It installs one five-minute timer. No web app deployment is needed. In Triggers check for **studyHubTick** and in Executions check for successful runs. Delete that trigger to stop it.
5. No Cloud Functions, Cloud Storage bucket or Firestore TTL policy is required. Free quotas still apply. The timer uses short-lived Google authorization, which can access project data outside the client rules. Never share the script or its logs with students. The browser receives pushes through the existing `sw.js` only on devices that opt in.

### Feature checks with two student accounts and the owner

Use separate browser profiles. Use a disposable Firebase project for destructive or time-based tests. Avoid creating test events in a real class calendar.

| Feature and data | How to test |
| --- | --- |
| Posts in `users/{uid}/wall` and threads, replies and comments in `campus` | Create a post as A, comment as B, then edit each as its author. Refresh the feed on the other device. Only authors see edit and delete controls. Try a nested discussion and delete a parent comment. The child remains. In Admin → Moderation select the content type and verify editing and confirmed deletion. Existing public feeds, accepted-friend privacy and shared discussions still work. |
| Buy & Sell and auto travel | As B, choose Contact Seller on A's listing or Chat with host on A's ride. As A, open Messages from either board and reply. Only those two UIDs can read the room in `marketplaceChats` or `rideChats`. Each `messages` document expires separately after 24 hours. No message text is copied to new inbox previews. Test a third account and the admin panel. This is access control. Firebase project operators with console access can still read stored data. |
| College calendar in `collegeEvents` | In Admin → College calendar, add, edit, then delete a semester 3 event. Check both student tabs for live updates. Choose semester 4 to check separation. Use semester 0 for all semesters. Download the CSV template, or upload a JSON array of objects with the same field names. Check the preview and confirm. Imports accept 1–100 events and reject duplicates. Personal study events remain separate. |
| Push and `reminderDevices` | In Study Calendar choose a semester and enable reminders on an HTTPS device. Allow browser notifications. Check a test event before 8 PM and again at 8 AM India time, including with StudyHub closed. Tap the notification to open the correct date. Turn off both reminders and message alerts to unregister. Reminders are best effort, within the scheduled hour. A device may delay or suppress delivery. Events starting before 8 AM still use the 8 AM day reminder. |
| Feedback in `feedbackWindows/current` and `feedback` | Check Profile & Socials while closed. In Admin → Feedback confirm opening. Verify the 72-hour window cannot reopen in the same Indian calendar month. Try 100 and 101 words. Only the owner can read the submitted name and text. Check individual delete, multiple selection, Select All, cancel and confirm. Each entry expires after 48 hours, independent of the window closing. |
| Reports in `lostItems` with lightweight `lostIndex` | Report an item with a busy photo. Verify the JPEG is under 200,000 bytes before upload. A direct image URL stays a link to an external host. Edit the report and toggle its status. Check that createdAt is unchanged, a peer cannot modify it and the owner can delete it in Moderation. Reports expire in seven days. |
| Server time and cleanup | The server writes `createdAt` and `timeChecks/{uid}`. The client uses elapsed time since synchronization, resyncs when the page returns and hides expired entries even before cleanup. In a test project check just before and after the boundaries, then run studyHubTick. The sweep runs about every six hours in bounded batches. Offline devices resync on reconnection. Older records created before the upgrade can only display their original stored times. |

In the Firestore Rules Playground, test a signed-out request, both student UIDs, an unrelated verified account and the verified owner. Try to change the author or createdAt, open a feedback window as a student, get someone else's feedback or access another pair's message. Each must be denied. Queries for expiring content use a small safety margin so requests can reach Firebase before the cutoff.

Local checks use Node.js with simulated accounts, no production writes and no secret keys. Run `node sync-test.cjs`, `node admin-test.cjs`, `node vault-test.cjs` and `node feed-test.cjs`. The simulated database checks application behavior. Use Firebase's own rules tests for authorization.

## Live data and privacy

| Area | Access |
| --- | --- |
| Public repository | Application code, Firebase web configuration, rules, tests, artwork and sample data |
| Campus directory | Verified members with completed profiles can read names, directory avatars, creator badges and privacy settings. |
| Profiles and posts | Profile details and feed posts live in each owner’s protected `wall` collection. A private wall is limited to the student and accepted friends, with an additional read for the designated owner for moderation. |
| Campus activity | Members can read discussions, replies, votes, notes, reports and ride listings. Ride requests and friendships are limited to the two participants. |
| Marketplace | Verified members can read available items. Only the two participants can read a conversation through the app. An optional public number on an active listing is separate from the private account record. |
| Mobile number | The student can read their own phone and verified email. Only the owner can list these protected contacts. A student can check availability of one number. |
| Personal workspace | Only the owning student account can read and change its roll number, friend list, bookmarks, courses, attendance, calendar, lab checklist, custom flashcards and theme. Project administrators can manage the database through Firebase. |
| Authentication | Firebase handles passwords and email verification. Firebase keeps the renewable session in browser local storage with IndexedDB as a durable fallback. It does not write email addresses or passwords to the shared directory. |

Firestore rules enforce ownership and the transition from pending to accepted. A pending request grants no access. Private accounts remain discoverable by name. Academic records, saved items and roll numbers are stored under the owner's private Realtime Database path. Legacy community data is now owner-only and copied on that student's first completed login. Earlier one-way connections do not grant access to private profiles.

To delete an account, go to **Account & sync → Delete account**, enter your password and confirm. The app deletes your records, releases the phone reservation together with the profile and deletes the Firebase sign-in. Keep the connection open throughout. Auth, Firestore and Realtime Database are separate services. A network interruption may require a retry. Other members’ comments on deleted posts may remain in their own records.

The service worker caches the 29 application resources for offline use. Firebase data and credentials are excluded from the cache. Sign-in and remote sync require an internet connection. Users editing the same private workspace on two devices should let each save finish before editing from the other device. The latest write to a private workspace replaces its previous version.

Publish the checked-in Firestore rules before deploying this version. The marketplace opens listeners only while in use. A single-field query selects available, owned or flagged records in `marketplaceItems`. Search and price sorting run locally over that selection. Messages use participant queries on `marketplaceChats` and an ordered window of 40 entries from the open conversation’s `messages` subcollection. The client atomically writes message text and a separate room pointer. The inbox only stores title and routing metadata for new messages.

### Free-plan limits

The live project uses Spark, with Firestore in Mumbai and Realtime Database in Singapore. Media stays in database documents. This version targets small groups and keeps live subscriptions for directory profiles, friendships, the Vault and other campus listings. Monitor [usage](https://console.firebase.google.com/project/studyhub-campus-os/usage) as membership grows. The app does not use Firebase Cloud Storage.

Photos and voice recordings are embedded in the corresponding database entries. The app checks encoded sizes before writing. Each post or report has a 950,000-character limit. A profile has a 240,000-character limit and the personal workspace has a 750,000-character limit. Notes accept up to 60 KB of text or Markdown. Shorten long recordings or use a smaller image if an attachment exceeds the limit.

## Calculator conventions

SGPA uses the credit-weighted mean of grades entered for this semester. An empty grade is ignored and an entered zero counts. Audit, qualifying and value-added rows do not affect GPA. CGPA includes graded credits from the current and earlier semesters of the selected branch. Use additional previous credits only for results you have not entered separately. Hiding a prescribed course removes it from calculations until restored.

Attendance uses total classes attended divided by total classes held. Each course also has its own result. With A attended out of T held, the minimum consecutive classes needed below 75% is `3T − 4A`. At or above 75%, the number you can miss is `floor((4A − 3T) / 3)`. The decision uses exact counts before rounding the displayed percentage.

## Deploy to GitHub Pages

1. Put all files at the root of a GitHub repository, including the `assets` folder. Push to `main`.
2. For an independent deployment, create a Firebase project and register a web app. Choose **Authentication → Sign-in method → Email/Password**. Enable email and password sign-in. Add your exact Pages hostname to **Authentication → Settings → Authorised domains**.
3. Create Cloud Firestore (Standard, default database) in production mode and Realtime Database in locked mode. Publish `firestore.rules` in **Firestore → Rules** and `database.rules.json` in **Realtime Database → Rules**. Alternatively run `firebase deploy --only firestore:rules,database --project YOUR_PROJECT_ID`. Keep both policies in sync with the deployed application.
4. In `cloud.js` and `admin.html`, set `config` to the new Firebase web app settings and `actions.url` to the full HTTPS Pages URL including the repository path. Update the links in this README. Never commit service-account keys or admin credentials. The [Firebase web configuration](https://firebase.google.com/docs/projects/api-keys) is public by design.
5. In GitHub, choose **Settings → Pages → Deploy from a branch → main → / (root) → Save**. Wait for the Pages workflow to succeed, then open **Visit site**.
6. Verify your own email, find your UID in Authentication and set the boolean `isCreator` to true only on your `users/{uid}` document through the privileged Firebase console. Create `admins/{uid}` with the string field `role` set to `owner` for your own verified account. Refresh the site to initialise empty catalogues. Neither role can be granted by the app.
7. Run `node sync-test.cjs` and `node vault-test.cjs` with a current Node.js release for the two-client simulation. It uses built-in modules and in-memory test doubles. Test database authorisation in Firebase and verify camera permissions on your device. Bump `VERSION` in `sw.js` on future releases.

## Repository contents

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `icons.js` | Shell, responsive layout, themes and icon library |
| `activity.js`, `activity-store.js` | Private activity views, source links and paginated Firestore access |
| `smart-feed.js`, `timeline-store.js`, `feed-test.cjs` | Feed ranking, Firestore pagination and local tests |
| `app.js`, `data.js`, `compat.js` | Views, controls, demo records and local migration |
| `scheduler.gs`, `appsscript.json` | Private trigger source and OAuth manifest for reminders and cleanup |
| `admin.html`, `admin-test.cjs` | Standalone admin panel and local checks |
| `curriculum.js`, `academics.js` | CSE courses, electives, semester selection, private grade calculations and catalogue editor |
| `vault.js`, `vault-files.js`, `links.js` | Resource sharing, document checks, downloads, uploader filters and URL handling |
| `media.js` | Camera, recorder, previews, permissions and notifications |
| `cloud.js`, `campus-data.js` | Firebase sign-in, state validation and compatibility with the original workspace |
| `marketplace-store.js`, `marketplace.js` | Listing queries, private conversations, sale management and moderation |
| `campus-store.js`, `campus.js`, `photo.js` | Firestore access, campus controls, ride board and canvas cropper |
| `firestore.rules`, `database.rules.json`, `firebase.json` | Firebase policies and deployment settings |
| `manifest.json`, `sw.js` | Installation and offline cache |
| `assets/` | `campus.svg`, `mark.svg`, `icon-192.png`, `icon-512.png`, `README.md` |
| `sync-test.cjs`, `vault-test.cjs`, `README.md` | Two-client simulation, file and link checks and setup guide |
