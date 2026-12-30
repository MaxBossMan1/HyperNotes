# HyperNotes product brief

A private notebook for everyday tasks and hands-on projects. Capture an idea on a Pixel while working, then review it on Windows without retyping anything. The first project is an RC boat. Planes and quadcopters should work with the same tools.

## Design decisions

- Use a dark charcoal dashboard with subtle borders and adjustable accent colors. Let users reorder and hide widgets. Keep quick capture reachable on mobile regardless of widget layout.
- Use a block editor with Markdown shortcuts for headings, lists and checkboxes. Mix text, tables and attachments within a note.
- Deliver reminders through the device notification system. Google Calendar integration is optional and outside the initial scope.

## First release walkthrough

1. Open Capture from the installed web app. Record “The hatch leaked on test two. Try a new seal and film the retest.” Add a photo or short clip. Save without choosing a project.
2. See whether the note is saved locally, syncing, synced or needs attention. Leave the workshop with no signal and reopen the app later to resume uploads.
3. On PC, find the note by searching “hatch”. Play the original, inspect the photo and correct the transcript. The summary distinguishes the observed leak from the proposed fix.
4. HyperNotes can label the note as a boat test and flag a filming opportunity. Review suggested tasks individually. Approve replacing the seal, edit the filming suggestion or dismiss it. Nothing changes in the project plan until approved.
5. Add a shopping list without a project. Keep it in the same Inbox and Today views without engineering fields.

## Milestones and issue backlog

Each checkbox is a candidate GitHub issue. Release each milestone after its checks pass. The first four form the MVP.

### v0.1 • Personal notebook
- [x] Scaffold a responsive TypeScript app with CI. Verify keyboard navigation and layout at 390 and 1440 px (HN-01).
- [x] Add private sign-in. Verify a second identity cannot read or write the owner's data (HN-02).
- [x] Capture paragraph notes with optional projects. Verify Inbox, search, project filtering, archive and restore, and revision conflict recovery in two browser contexts (HN-03).
- [x] Build Today and manual checklists with due dates. Create a note on one device and complete a linked task on another (HN-04).
- [x] Export notes and tasks as JSON and readable Markdown. Restore a test export before storing irreplaceable notes.

- [x] Customize dashboard widgets and accent color, reload and verify preferences persist.
- [x] Edit a note with headings and checkboxes using Markdown shortcuts. Verify the block order and checked state survive sync and export.

- [x] Verify standalone HTTPS installation and the shopping and RC boat workflows on Windows and Pixel (HN-08).

### v0.2 • Workshop capture
- [ ] Test microphone access and offline recording on the Pixel early. Confirm playback on Windows. Handle denied permission and recording interruptions.
- [ ] Implement durable local drafts and retryable sync. Test airplane mode, reload, reconnect and duplicate retries.
- [ ] Validate Drive integration per the [architecture plan](architecture.md). Attach photos and short reference videos. Show upload progress per file.

### v0.3 • Transcription
- [ ] Support opt-in transcription of voice notes, editable text, playback and retry. Test noisy recordings with Fusion, PETG and Elegoo terminology.
- [ ] Build an AI usage panel showing minutes transcribed, summaries generated, estimated monthly spend by feature and remaining budget. Enforce a configurable spending limit. Verify manual capture still works at the limit.

### v0.4 • Assisted organization
- [ ] Generate summaries, tags and reversible project labels. Leave ambiguous notes in Inbox. Preserve manual corrections.
- [ ] Review, edit, approve or dismiss proposed tasks and project changes. Replay a job and double-click approval to verify no duplicate tasks.
- [ ] Run the full walkthrough on both devices with both home computers offline during capture.

### Later releases
- **v0.5** Test device notifications for one-time and recurring reminders. Add reusable lists and an engineering log. Link Fusion revisions to Elegoo Slicer settings, Centauri Carbon 2 Combo print results, costs, failures and retests.
- **v0.6** Build a YouTube workspace with story beats, shot lists and a Premiere reference sheet containing clip names, timecodes and links to source notes. Keep raw footage in the editing workflow.
- **v0.7** Explore source-linked project Q&A, weekly digests and optional local processing. Evaluate native Android if lock-screen recording, widgets or background transfers become essential.
