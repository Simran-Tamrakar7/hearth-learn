# Hearth — User Manual

A plain-language guide for people who **use** Hearth (learners and admins). Developers: see the other files in this folder.

> Keep this file in step with the app. Any change to what a user sees or can do must update the matching section here (see `AI_INSTRUCTIONS.md`).

---

## 1. Accounts

### 1.1 Request an account (Sign up)
1. Open the site and choose **Sign up** (`/login/signup`).
2. Enter your name, a valid email address, an optional **phone number**, and a password of **at least 8 characters** (typed twice). A strength bar shows how strong it is.
   - Phone: type it as `98XXXXXXXX` (Nepal is assumed) or with a country code like `+977 98XXXXXXXX`. Each number can belong to one account only.
3. Submit. You see **Request sent** and get a confirmation email. You **cannot sign in until the admin approves you**.
4. When the admin approves or rejects you, you get another email.

Signing up never gives admin rights. There is only one admin account.

### 1.2 Sign in
- On `/login`, type your **email or phone number** in the same box, then your password. The icon changes to show which one was recognised. Email is not case-sensitive; phone numbers can have spaces, dashes or `+977`.
- The eye icon shows/hides the password.
- **Sign in with Google** appears only if the site owner has set it up. A new Google account also waits for admin approval.
- Each person signs in with their **own** account. What you can do depends on the role and permissions the admin gives you.
- Messages you may see:
  - *Waiting for admin approval* → your account is still pending.
  - *Your signup was not approved* → an admin rejected it.
  - *Incorrect password* / *No account found with that email or phone number* → check the details or reset your password.

### 1.3 Forgot password
1. `/login` → **Forgot password**.
2. Enter your **email or phone number**. A **6-digit code** is emailed to the address on your account (shown partly hidden, e.g. `s****n@gmail.com`; valid 15 minutes).
3. Enter the code (5 tries), then choose a new password (8+ characters).
4. You can request a new code once a minute, up to 5 times an hour.
5. After the change you get a **"password was changed"** email. If it wasn't you, reset again and tell the admin.

### 1.4 Profile (avatar menu → Profile)
Change your name, **phone number** (add, change or clear it) and avatar, change your password (needs the current one — you get an email afterwards), and see your streak, badges and stats.

### 1.5 Sign out
Avatar menu → **Sign out**.

---

## 2. Your data is yours
Everything you create — notes, highlights, margin notes, feedback, trail progress, streaks, badges, certificates, showcase items, Life Lab attempts and preferences — is saved **to your account only**. Other users (including other learners on the same computer) cannot see or change it. Only showcase items you mark **Public** are visible to others.

Some reading data (manual progress, custom table-of-contents edits, pins, your own added books/games/recipes) is kept **in this browser**, separately for each signed-in user. It does not follow you to another device.

---

## 3. Getting around
Top bar: **Manuals, Library, Life Lab, Notes, AI, Showcase Wall**. **Rest** opens the Break Room. The avatar menu holds **Profile, Settings, Admin** (admins only) and **Sign out**. An admin may switch some rooms off for everyone; switched-off rooms disappear from the bar.

---

## 4. Dashboard (`/dashboard`)
Your home: progress on study trails, streak, pinned items, a daily quote and quick links. Tick a trail chapter to mark it done. Your **streak** goes up when you complete a chapter on a new day. Your first completed chapter earns a badge.

## 5. Manuals (`/manuals`)
Long-form guides: Playwright, Cypress E2E Testing, Apache JMeter, SQL for QA, Testing Types and the Hearth manual.
- **Two shelves:** **Learning Library** holds the official manuals (badge **Official**) — everyone can read them, only the admin can change them. **My Manuals** holds your own **Private** manuals — only you and the admin can see them. Admins also get **Learners' manuals** to view and manage other users' private manuals.
- **Catalog:** search, filter by category or level, pin. Manuals you may delete have a **bin** button on their card; manuals you may edit have a pencil.
- **Add a manual:** learners click **New private manual** on **My Manuals** (needs the Create permission from the admin); the admin clicks **New official manual** on the **Learning Library**. Fill in the name (required), optional description, category, tags and cover link, then **Create & open**. Duplicate names are refused with a link to the existing manual. Enter submits, Escape closes.
- **Levels:** every chapter is tagged **Beginner, Intermediate, Advanced or Pro**. In the reader, pick a level above the chapter list to see only those chapters; Previous/Next then stay inside that level. On the catalog, the **Level** chips show which manuals have chapters at that level. Your choice is remembered for each manual.
- **Reader:** pick a chapter; tabs **Full Content / Summary / Quiz & Activities**.
- **Highlight** text by selecting it; mark highlights **Review later** to see them on the Notes page the next day.
- **Margin notes** and **chapter feedback** (rating + comment) are saved to your account.
- **Quiz** questions are generated by AI when available.
- **Export** a manual as PDF, Word (DOCX) or print it from the header.
- **Everything is saved to your account**: manuals and chapters stay after a refresh, sign-out, on another device, and after clearing the browser. If a save fails (offline) you see a message and it is retried. If the same manual was changed somewhere else first, you see **"Not saved — newer version found"**: reload the page and redo your change. Chapters follow their manual: you can add, edit and delete chapters only in manuals you may edit.
- **Editing** (pencil icons, block editor, chapter level, adding chapters, table-of-contents changes, AI generation) appears only if the admin gave you that role or permission (see §14).

## 6. Library (`/library`)
A list of recommended books that open on external sites. Filter by shelf, save books, add your own books, hide built-in ones, or edit/delete books you added.

## 7. Notes & Tags (`/notes`, `/tags`)
Write notes (title + body), optionally linked to a trail; delete your own notes. Highlights marked *Review later* that are due appear here. `/tags` shows a tag cloud of your notes. Your first note earns a badge.

## 8. AI (`/ai`)
Needs the **AI** permission from the admin. Without it, chapter quizzes still work in offline mode.

- **Coach:** pick a mode (Explain, ELI5, Summarize, Quiz, Flashcards, Study notes, Next topic, 7-day plan) and paste a topic or notes.
- **CV Maker:** choose a template and generate a CV draft.
If AI is not configured on the site you will see *AI is not configured*.

## 9. Life Lab (`/life-simulator`)
Practice arenas — Interview, Bug Hunt, Founder, Crisis, Negotiation, Refactor. Generate a scenario, write your answer, get STAR scores, feedback and XP. Past attempts are listed per arena. Needs AI to be configured.

## 10. Showcase Wall (`/showcase-wall`)
Build your portfolio: add items with title, description, category, thumbnail and links. Mark each **Private** (only you) or **Public** (in the public gallery). Edit, reorder or delete your own items. Featured GitHub projects are shown too.

## 11. Break Room (Rest button)
- **Timer** (`/rest`): 5/10/15-minute breaks.
- **Games** (`/rest/games`) and **Cookbook** (`/rest/cookbook`): browse, add your own, edit or delete them, hide built-ins.
- **Retro** (`/rest/retro`): ambient sounds with a volume slider, plus trivia.

## 12. Certificates (`/certificates/<id>`)
When you have completed **every chapter** of a study trail, you can open its certificate and print it. Each certificate has a unique code.

## 13. Settings (avatar menu → Settings)
Theme, accent colour, font size and reading preferences. These follow your account.

---

## 14. For admins

### 14.1 The admin account
- There is **one** admin: username **`admin`**, password **`admin`** (unless the site owner set a different one). Change it from Profile → Change password when the site keeps its data.
- Nobody else can become admin; the admin account cannot be rejected, disabled or downgraded.

### 14.2 Approving people (`/admin`)
1. Open **Admin** from the avatar menu.
2. Pending requests are listed. **Approve** (the user can sign in and gets an email) or **Reject**.
3. Bulk actions are available for several users at once.

### 14.3 Roles
Open a user in Admin and pick a **Role**:

| Role | What they can do |
|---|---|
| Learner | read, highlight, take notes, use the Break Room — no editing, no AI |
| Editor | Learner + create, edit, merge and reorder manual content |
| Manager | everything an Editor can, plus delete content and use all AI features |

Picking a role resets that user's permissions to the role's set. You can then switch single permissions on or off.

### 14.4 Permissions per user
New users start as Learner with no permissions. The individual switches:

| Permission | Lets the user… |
|---|---|
| Create manuals | add new manuals |
| Edit manuals / parts / chapters | edit chapter text and blocks, save built-in chapters |
| Delete manuals / parts / chapters | delete content |
| Merge parts | merge chapters/parts |
| Reorder / move parts | move chapters/parts |
| AI manual generation | use all AI features: AI Coach, CV Maker, AI quizzes, Life Lab and AI manual generation |

Changes take effect on the user's next page load — no need to sign out.

### 14.5 Rooms on/off
In Admin/Settings, switch rooms (Library, Life Lab, Notes, AI Coach, Break Room, Cookbook, …) on or off for **everyone**. A switched-off room disappears from the menu, and its features stop working for learners (the admin can still test it).

### 14.6 API documentation
Admins can open **`/api-docs`** to browse and try every API (Swagger).

### 14.7 Categories
Admins can manage manual categories from Settings.

---

## 15. Troubleshooting
| Problem | What to do |
|---|---|
| Can't sign in after signing up | Wait for admin approval |
| "Your session is no longer valid" | Sign in again. If your account can't be found, the site's database was reset: sign up again |
| No reset code email | Check spam; wait a minute and resend; ask the admin if email is set up |
| Phone number not recognised | Sign in with your email, then add the number in Profile. A number used by another account is refused |
| Editing buttons missing | Ask the admin for an Editor/Manager role or the matching permission |
| "You don't have permission" on AI / Life Lab | Ask the admin for the AI permission |
| "This room is turned off" | The admin switched that room off |
| Certificate refused | Finish every chapter of that trail first |
| AI says not configured | The site owner hasn't set up AI |
| Progress missing on another device | Manual reading progress is stored per browser |
