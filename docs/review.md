# Feature review

1. Start each task from current main on feature/HN-XX-description, or continue its existing branch. Check for local edits first.
2. Run the task checks. For UI work capture every changed route and important state in Playwright at 1440×900 and 390×844. Use synthetic data. Include before and after views for major redesigns. Inspect renders for missing icons, clipping, overflow and readable text.
3. Show the rendered screenshots in the handoff automatically. Offer an interactive preview separately. Report branch, commit, scope, checks, failures and untested devices. Keep generated images out of Git.
4. Push the feature branch when authorized and verify the remote hash before moving to another session. Clearly mark local-only work. Check hosted CI when accessible.
5. Address feedback on the same branch, rerun affected checks and refresh renders. Merge only after explicit approval. Verify main contains the approved changes before starting the next task.
