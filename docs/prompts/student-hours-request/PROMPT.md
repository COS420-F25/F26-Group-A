# Build the student "Request from your instructor" page and its tests

Paste everything below this line into a new Claude Code session opened at the repo root.

---

## 0. How to run this prompt

Start in **plan mode**. Do not edit any file until the plan in Part B is approved.

Load these skills before you read any code, in this order:

1. `anthropic-skills:working-with-ai` and `anthropic-skills:ai-software-development`. These set the rules for how you work: spec first, data layer first, one PR per nameable unit, mutation check on tests, screenshots for UI, stop and ask on data-model decisions, never open a PR without approval.
2. `superpowers:brainstorming`, then `superpowers:writing-plans` for Part B.
3. When the plan is approved and you leave plan mode: `superpowers:using-git-worktrees`, `superpowers:test-driven-development`, `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, and `run` (for the Playwright screenshots).

Read these inputs before planning. They are the spec. Prose in this prompt is a summary of them, not a replacement.

| Input | Where | What it is |
|---|---|---|
| Mockup | `docs/prompts/student-hours-request/mockup-student-hours-request.png` | The screen to build. Visual spec. |
| Design class diagram (DCD) | `docs/prompts/student-hours-request/dcd.pdf` (one large page; render crops with `pdftoppm -r 150 -x -y -W -H`) | Sections 2, 4, 5 are the ones that matter here. |
| Walkthrough | `Deliverables/Deliverable 2/Reflection Groups in CollaborAITE — Walkthrough.pdf` pages 6, 9, 15 | Earlier student survey screens, list view, waiting screen. |
| Use cases | `Deliverables/Deliverable 2/Use Case Descriptions Compilation.docx` UC2, UC13, UC14 | Why the instructor asks for hours. |
| SRS | `Deliverables/Deliverable 2/Group Ants_ SRS.docx` sections 2.5, 4.3.3, 5.3, 5.4.3 | Constraints: 3 to 5 per group, 2 shared windows, error message rules. |

Branch names follow `<type>/<description>`, lowercase, 2 to 5 words. Create branches without asking. Commit and push freely. Do not open or merge a pull request; end each unit with the branch pushed and the PR title and body you propose.

---

## Part A. Where the code is today

Everything below was checked against commit `4a7b01e` on `main` on 2026-12-03. Treat it as a starting map, not as ground truth. Before you plan, re-open each cited line and confirm it still says what this section says. Report any line that moved or changed.

### A1. What the app is

StudyBuddies helps an instructor put students into reflection groups. The instructor sends a survey. Students say when they are free each week. The app proposes groups where everyone shares at least two meeting hours. The instructor reviews, moves people, and publishes.

The front end is Astro 7 with React 19 islands. Data lives in Firebase Firestore. Tests use Jest 30 with Testing Library in jsdom. There is no end-to-end test tool installed. CI runs `npm ci` and `npm run test` on Node 20 ([test.yml](../../../.github/workflows/test.yml)). On 2026-12-03 all 19 suites and 190 tests pass locally.

### A2. How a student gets to the survey today

- [App.jsx:12-27](../../../src/App.jsx#L12-L27) builds the sidebar. A student sees two links: `surveys` and `my-group`. Routing is by URL hash.
- [App.jsx:77-85](../../../src/App.jsx#L77-L85) picks the student screen. `surveys` renders `StudentSurveys`. `my-group` is a one-line placeholder.
- [StudentSurveys.jsx:11](../../../src/react-components/survey/StudentSurveys.jsx#L11) subscribes to all open surveys. Lines 13-15 keep only surveys sent to this student. Line 26 opens the chosen survey in `SurveyFlow`.
- The DCD (section 2, box `StudentSurveys`) says this component should also hold `request: HoursRequest | null` and pass an `onReply` callback down. Neither exists in the code yet.

### A3. How the availability grid works today

- [AvailabilityGrid.jsx:9-17](../../../src/react-components/survey/AvailabilityGrid.jsx#L9-L17) takes `startHour`, `endHour`, two `Set`s (`value` for available, `ifNeededValue` for if-needed), `onChange`, `disabled`, and `mode`.
- Line 24 builds the hour rows from `startHour` to `endHour`. Every day gets every hour. There is no idea of a "not offered" cell.
- Lines 26-41 decide what a click or drag does: `paint` adds to available, `ifNeeded` adds to if-needed, `erase` clears. Each change calls `onChange(nextAvail, nextIfNeeded)` with new `Set`s.
- Lines 88-99 render one `<button>` per cell with `data-slot`, `data-on`, `data-if-needed`, `aria-pressed`, and an `aria-label` like `Mon 6 PM`. There is no "suggested by your instructor" state.
- The DCD (section 2, box `AvailabilityGrid`) wants a different shape: `offeredWindows: Slot[]`, `value: TimeSlot[]`, `onChange(times: TimeSlot[])`. The code has not moved to that shape.

### A4. How the survey step uses the grid

- [SurveyFlow.jsx:311-370](../../../src/react-components/survey/SurveyFlow.jsx#L311-L370) is the availability step. Lines 318-334 draw the three mode buttons (Available, If Needed, Erase). Lines 343-357 render the grid. Lines 358-368 draw the legend with three swatches.
- Answers are stored as `{ available: string[], ifNeeded: string[] }` under the availability question id ([SurveyFlow.jsx:353-355](../../../src/react-components/survey/SurveyFlow.jsx#L353-L355)). Older answers were a plain array; [groupRounds.js:247-251](../../../src/react-components/groups/groupRounds.js#L247-L251) reads both shapes.
- [SurveyFlow.jsx:175-194](../../../src/react-components/survey/SurveyFlow.jsx#L175-L194) saves. If Firestore says `permission-denied`, line 188 tells the student the survey is closed.

### A5. Slot ids and labels

- [slots.js:1-3](../../../src/react-components/utils/slots.js#L1-L3): a slot is a string like `Mon-18`. `DAYS` is Mon through Sun. `hourLabel(18)` gives `6 PM`.
- [groupRounds.js:18-21](../../../src/react-components/groups/groupRounds.js#L18-L21): `slotLabel("Mon-18")` gives `Mon 6 PM`.

### A6. The instructor side of "ask for hours" already exists

- [ReviewGroups.jsx:195](../../../src/react-components/groups/ReviewGroups.jsx#L195) has the menu item "Ask {name} to add hours".
- [ReviewGroups.jsx:399-410](../../../src/react-components/groups/ReviewGroups.jsx#L399-L410) calls `askForHours(surveyId, uid)` and records `askedAt` in the round.
- [groupService.js:59-65](../../../src/react-components/groups/groupService.js#L59-L65) writes `surveys/{surveyId}/hourRequests/{uid}` with only three fields: `uid`, `message`, `askedAt`. The message is the constant at [groupRounds.js:3](../../../src/react-components/groups/groupRounds.js#L3): "Can you add an hour or two?".
- [ReviewGroups.jsx:267-275](../../../src/react-components/groups/ReviewGroups.jsx#L267-L275) shows "Asked for hours" and, if the student saved again later with if-needed hours, "Added N if needed hours". So the instructor side already detects a reply by looking at the response's `updatedAt`.
- [ReviewGroups.jsx:300-302](../../../src/react-components/groups/ReviewGroups.jsx#L300-L302) promises students: "Requests for hours name no group and no classmate." The mockup repeats this promise. Keep it.

### A7. Domain helpers that are written but not wired to any screen

All in [groupMatchingRound.js](../../../src/react-components/groups/groupMatchingRound.js), all tested in [groupMatchingRound.test.js:174-238](../../../src/react-components/__tests__/groupMatchingRound.test.js#L174-L238):

- `suggestWindowsFor(uid, students, offered, { minClassmates: 3, max: 2 })` (lines 145-167) picks up to two offered slots the student has not marked that at least three classmates can make. This is where the mockup's two chips (`Wed 6-7 PM ET`, `Wed 7-8 PM ET`) and the line "These times work for several classmates" come from.
- `addIfNeeded(answer, windows)` (lines 169-177) adds slots to the if-needed list without touching available. This is the "Add these hours as If needed" button.
- `isPending(request)` (line 179) is true when a request has no `reply` and no `closedAt`. The test at line 234 uses `reply: "added"`.
- `PRESETS` and `applyPreset` (lines 14-24) define offered windows such as weekday evenings 5 to 8 PM. Nothing in the survey builder uses them yet.

Note the gap: `suggestWindowsFor` needs every classmate's answers. A student is not allowed to read those (see A9). So the suggestion must be computed on the instructor side when the request is sent, and stored in the request.

### A8. Firestore data shape today versus the DCD

| Thing | Code today | DCD section 5 |
|---|---|---|
| Survey hours | `startHour`, `endHour` ([surveyService.js:23-36](../../../src/react-components/survey/surveyService.js#L23-L36), rules lines 85-86) | `offeredWindows: Slot[]`, `deadline: Timestamp` |
| Availability answer | `{ available: string[], ifNeeded: string[] }` | `TimeSlot[]` where `TimeSlot = { slot, ifNeeded }` |
| Hours request | `{ uid, message, askedAt }` | `{ uid, message, askedAt, reply?, closedAt? }` |
| Shared constants | spread across `groupRounds.js`, `groupMatchingRound.js`, `auth.js` | one `data-model.js` |

The DCD is the target. The code is one step behind it. Do not migrate everything in this piece of work. Part B says which gaps to close and which to leave.

### A9. Security rules that block the page as drawn

[firestore.rules](../../../firestore.rules):

- Lines 127-129: a student may create or update their response **only while the survey is `open`**. The mockup says "Your answers are saved. Only your meeting times can change now." That is a state the rules do not allow.
- Lines 158-161: a student may **read** their own `hourRequests/{uid}` document but may **not write** it. So a student cannot store a reply there today.
- Line 108: the instructor may change only `status` on a survey. `offeredWindows` and `deadline` cannot be added to an existing survey.

### A10. Tests that exist for this area

- [AvailabilityGrid.test.jsx](../../../src/react-components/__tests__/AvailabilityGrid.test.jsx): 8 tests. They click cells with `fireEvent.click(el, { detail: 0 })` because the grid uses pointer events for real clicks. Follow that pattern.
- [StudentSurveys.test.jsx](../../../src/react-components/__tests__/StudentSurveys.test.jsx): 1 test. It mocks `@survey/surveyService` with `jest.mock(..., { virtual: true })`.
- [SurveyFlow.test.jsx](../../../src/react-components/__tests__/SurveyFlow.test.jsx): 3 tests, same mock style.
- [ReviewGroups.test.jsx](../../../src/react-components/__tests__/ReviewGroups.test.jsx) and [GroupsDemoPage.jsx](../../../src/react-components/screens/GroupsDemoPage.jsx) show the repo's pattern for testing a screen without Firebase: pass a `service` object as a prop, and ship a `demoGroupService.js` with fake data for a demo route. Reuse that pattern. Do not invent a new one.

### A11. What the mockup adds that no code has

Read `mockup-student-hours-request.png` and confirm each item:

1. Title "Reflection group survey · Round 1" and the line "Your answers are saved. Only your meeting times can change now."
2. Grid with Sat and Sun greyed as **Not offered**. Only 5, 6, 7 PM rows. Mon 5 and 6 PM are **Available** (solid). Thu 7 PM is **If needed** (dashed). Wed 6 and 7 PM are **Suggested by your instructor** (orange outline, light fill).
3. A four-item legend: Available, If needed, Suggested by your instructor, Not offered.
4. Right-hand card "REQUEST FROM PROF. SMITH / Can you add an hour or two?" with explanation text, two time chips, and three choices: "Add these hours as If needed" (primary), "Put me in a group that picks its own time", "My instructor can decide".
5. Footer in the card: "Answer by Fri, Nov 13. Your instructor sees only which option you pick."
6. A privacy note below the card: "This request names no group and no classmate. Classmates never see your hours."
7. A footer bar: "Your other answers stay as they are." and a primary button "Update my hours".
8. Header right: "Eastern Time (ET) · List view". The walkthrough (page 9) shows times in UTC and a list view with one dropdown per hour. The code has no time zone handling and no list view.
9. Left rail: CollaborAITE, course name, "Reflection group survey", "# general", "# announcements", "How reflection groups work", "Settings", user card. The code's sidebar ([App.jsx:131-176](../../../src/App.jsx#L131-L176)) has none of the channel items. The DCD does not model channels.

---

## Part B. Plan it the way a senior engineer would

Approach this with the perspective, standards, and habits that a senior Google software engineer represents. Concretely that means:

- A short design note with **alternatives considered** comes before code. Reviewers approve the design, then the diff.
- Changes land as **small, reviewable units**, each one thing you can name and confirm. Nothing lands without tests. Tests run in CI, not only on your laptop.
- Tests are **hermetic and deterministic**. No network, no real Firebase, no clock dependence, no sleeps. A flaky test is a bug.
- Tests check **behavior a user or caller can see**, not private methods. Test names read as sentences. Prefer clear, slightly repetitive tests over clever shared helpers.
- **Backward compatible reads.** Old documents in Firestore must still render. New fields are optional until every writer sets them.
- **Reuse before build.** Name the existing component, helper, or pattern you considered for each new piece, and why it does or does not fit.
- **Readability.** Plain names, no abbreviations, one idea per function. Match the style already in the file you are editing.

Before you write the plan, answer in one paragraph: *what are the common problems and key errors people hit when they add a "reply to a request" feature on top of a survey that is already closed?* Use that answer to shape the plan.

### B1. The plan must open with two "why" sections

Your plan document starts with these two sections, in this order, before any task list:

**Why this approach.** Explain, for a reader at grade-12 reading level, why you are building it this way and not another way. Cover at least: why the reply lives where you put it; why the suggested windows are computed on the instructor side and stored; why you extend `AvailabilityGrid` instead of writing a second grid; why the data-layer change goes first; why the work is split into the units you chose. Name the alternative you rejected for each and the cost of being wrong.

**Why these tests.** Explain what each test layer is for and what bug it would catch. State which tests are small (pure functions), which are medium (React components with a fake service), and which cannot be automated in this repo today (Firestore rules, real browser) and what you will do instead. Say plainly what will remain untested.

### B2. Decisions you must raise, not resolve

These touch the data model or security rules. Give your recommendation for each, then **stop and wait** for an answer before leaving plan mode. Do not pick silently.

1. **Where the student's reply is stored and who may write it.** Recommended: the student may update only `reply`, `repliedAt` on `surveys/{surveyId}/hourRequests/{uid}`, with `reply` one of `"added" | "ownTime" | "instructorDecides"`, and the rules allow exactly those two keys for `request.auth.uid == studentUid`. Alternative: store the reply inside the response document.
2. **Letting a student change hours after the survey closed.** Recommended: while a pending hours request exists for this student, the rules allow a response update whose `answers` diff touches only the availability question id (`availability` in both [surveyService.js:19](../../../src/react-components/survey/surveyService.js#L19) and [groupMatchingRound.js:73](../../../src/react-components/groups/groupMatchingRound.js#L73)). Alternative: the instructor reopens the survey.
3. **Storing the suggested windows.** Recommended: `askForHours` gains a `suggested: Slot[]` field computed by `suggestWindowsFor` on the instructor side at ask time, because the student cannot read classmates' answers. This changes [groupService.js:59-65](../../../src/react-components/groups/groupService.js#L59-L65), the `askForHours` call in [ReviewGroups.jsx:399-410](../../../src/react-components/groups/ReviewGroups.jsx#L399-L410), and the demo service.
4. **Offered windows.** The grid needs "Not offered" cells, but surveys only have `startHour` and `endHour`. Recommended for now: read `survey.offeredWindows` when present, else derive offered windows as every day between `startHour` and `endHour`. Do not change the survey builder or the create rules in this work. Mark this as provisional in the code comment.
5. **Deadline text.** "Answer by Fri, Nov 13" needs a date. Recommended for now: `askedAt` plus seven days, formatted like [ReviewGroups.jsx:72](../../../src/react-components/groups/ReviewGroups.jsx#L72). Say it is provisional.
6. **Time zone label and List view.** Recommended: render "Eastern Time (ET)" as a constant label only, no conversion, and leave "List view" out of this work. Both become their own follow-up units.
7. **Left rail.** Recommended: out of scope. The page renders inside the existing `App.jsx` shell. Channels are not in the DCD.

### B3. Shape of the work

One branch and one proposed PR per unit, in this order. Each unit is green in CI before the next starts.

**Unit 1. Data layer and domain** (`feat/hours-request-reply-model`)
- `HoursRequest` gains `suggested`, `reply`, `repliedAt`. Constants for the three reply values live next to `isPending`.
- A pure helper that turns (current availability answer, request, chosen reply) into the next answer and the next request fields. Build on `addIfNeeded`.
- `surveyService`: `watchMyHoursRequest(surveyId, uid, onData, onError)` and `replyToHoursRequest(surveyId, uid, reply)`. `saveResponse` stays as is.
- `groupService.askForHours` stores `suggested`. `demoGroupService` matches.
- `firestore.rules` changes from B2 items 1 and 2.
- Tests: small tests for the helper and constants. If `@firebase/rules-unit-testing` plus the emulator is acceptable to the user, add rules tests as a medium suite with a separate npm script; otherwise list the rules as untested and give the manual check steps.

**Unit 2. Grid states** (`feat/grid-offered-suggested-states`)
- `AvailabilityGrid` gains `offeredWindows` and `suggested` props. A cell outside `offeredWindows` is disabled, has `data-offered="false"`, and an `aria-label` ending in "not offered". A suggested cell has `data-suggested="true"`. Keep the current `Set` based `value`, `ifNeededValue`, `onChange(nextAvail, nextIfNeeded)` contract so `SurveyFlow` keeps working. Do not switch to the DCD's `TimeSlot[]` shape in this unit; note it as a follow-up.
- Legend gets the fourth and fifth items.
- Tests extend `AvailabilityGrid.test.jsx`: not-offered cells ignore clicks and drags; suggested cells still paint; existing eight tests unchanged.

**Unit 3. The page** (`feat/student-hours-request-page`)
- New `AvailabilityRequestCard` as the DCD draws it: props `request`, `suggested`, `onReply`, no state.
- `StudentSurveys` gains `request` state from `watchMyHoursRequest`, accepts a `service` prop with the demo pattern, and renders the mockup layout when a pending request exists: title with round number, the three-mode toolbar, the grid, the card, the privacy note, the footer with "Update my hours".
- "Add these hours as If needed" adds the chips to if-needed in the grid and saves both the response and the reply in one action. The other two buttons save only the reply. "Update my hours" saves the grid as edited.
- A demo route like `GroupsDemoPage` so the page can be opened without Firebase.
- Tests in a new `StudentHoursRequest.test.jsx`: each of the three choices calls the service with the right arguments; the if-needed path changes exactly the suggested slots and nothing else; a closed-survey `permission-denied` shows the SRS 5.4.3 style message (what failed, which function, what to do); no classmate name or group name appears anywhere in the rendered text.
- Screenshots with Playwright against the demo route, attached to the proposed PR body. If Playwright is not installed, say so and ask before adding it.

### B4. What every unit's report must contain

Report at the level a reviewer can act on, in this order:

1. A diagram of the data flow (instructor asks, request stored, student replies, instructor sees reply) with one worked example using the mockup's data.
2. The three test questions, answered separately: which suite ran (full or subset, local or CI); what the mutation check caught (break the code 2 to 3 ways, name the test that failed each time); what new code has no test.
3. Screenshots for Unit 3.
4. Adjacent defects you noticed and left alone, with one line each on why.
5. The branch pushed, the PR title and body you propose, and the base branch (`staging`, per recent history).

Plain technical English throughout. Short sentences. No filler.
