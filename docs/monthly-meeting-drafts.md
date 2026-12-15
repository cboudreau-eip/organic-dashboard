# Monthly meeting drafts

## Prepare a meeting

1. Open Monthly review. Choose a completed reporting month and select **Run review**.
2. Select **Edit meeting draft**. The first draft uses the automated headline, findings, search explanations and recommendations for that month. Later visits open your last save.
3. Write one finding per line. Open a recommendation to change the action, decision question, proposed lead, deadline, agenda slot or success measure. Expand **Original evidence** to check the underlying suggestion when the same evidence is available.
4. Use the placement menu and arrows to choose and rank the meeting priorities. **Leave out** keeps an item in the draft and removes it from the preview. **Add priority** creates your own item.
5. Choose **Preview draft** and compare the text with the automated review and coverage checks below. Choose **Save draft** to keep it. A preview alone does not save, send or publish anything.

If source results change, the saved wording stays intact. **Mark sources reviewed** acknowledges the new results without rewriting the text. **Restore suggestions** replaces the working copy with the current automated review, including the default priority order. Discard edits to return to the previous save before saving again.

## Release and verification

Apply only the new migration `supabase/migrations/20261215120000_monthly_meeting_drafts.sql` before releasing the matching dashboard and API. It creates an independent table, row access policies and a version trigger. It does not backfill or modify any report, calendar or import. The authenticated dashboard uses its existing Growth Hunter access check. Analysts and admins can read and save their own monthly drafts. Viewers retain read-only access to the automated review.

The endpoint `/api/analytics/monthly/draft` reads one month at a time. Saving inserts version 1 or updates only the expected version for the signed-in user and month. A conflict keeps the working copy on screen. Copy any unsaved wording before choosing **Load saved version**. There is one current save per month, without a revision archive. Roll back the application independently if needed and retain the draft table.

The November 2026 fixture covers partial lead coverage, a missing year comparison, edited wording, order, exclusions, a changed source and a conflicting save. Run `node --test tests/monthly*.test.mjs` to exercise the report and editor, including the database policies in isolated PostgreSQL. The preview uses `meetingOutline` in `lib/monthly-draft.js`. A future slide generator should use this same projection for editorial text, read verified metrics and coverage directly from the monthly report, and check for source changes before generating slides.
