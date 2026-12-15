# Monthly meeting drafts

## Prepare a meeting

1. Open Monthly review. Choose a completed reporting month and select **Run review**.
2. Select **Edit meeting draft**. The first draft uses the automated headline, findings, search explanations and recommendations for that month. Later visits open your last save.
3. Write one finding per line. Open a recommendation to change the action, decision question, proposed lead, deadline, agenda slot or success measure. Expand **Original evidence** to check the underlying suggestion when the same evidence is available.
4. Use the placement menu and arrows to choose and rank the meeting priorities. **Leave out** keeps an item in the draft and removes it from the preview. **Add priority** creates your own item.
5. Choose **Preview draft** and compare the text with the automated review and coverage checks below. Choose **Save draft** to keep it. A preview alone does not save, send or publish anything.

If source results change, the saved wording stays intact. **Mark sources reviewed** acknowledges the new results without rewriting the text. **Restore suggestions** replaces the working copy with the current automated review, including the default priority order. Discard edits to return to the previous save before saving again.

## Download the presentation

After saving the draft, select **Download PowerPoint** in the meeting draft header. The browser generates an editable PowerPoint file for the selected month. The download reads the saved draft again and uses the source figures from the review on screen. It makes no database changes.

- Save pending edits first. If another tab saved a newer draft, run the review again.
- If the source results changed, compare your text against the new numbers. Use **Mark sources reviewed** and **Save draft** once the text is accurate. If the analysis failed, retry the review first.
- The opening decisions and closing commitments use your priority order. The discussion slides group included recommendations by the starting minute in the agenda slot. A custom item without a recognized slot goes into the opening discussion.
- Check speaker notes for original supporting evidence when available. If evidence changed, an earlier recommendation may no longer have a matching source. The export does not substitute the new page or query for the old one.
- Partial totals and contact figures flagged for verification stay out of the numeric comparisons. Add prior commitments, approved goals or external test results to the draft only after confirming them.

## Release and verification

Apply only the new migration `supabase/migrations/20261215120000_monthly_meeting_drafts.sql` before releasing the matching dashboard and API. It creates an independent table, row access policies and a version trigger. It does not backfill or modify any report, calendar or import. The authenticated dashboard uses its existing Growth Hunter access check. Analysts and admins can read and save their own monthly drafts. Viewers retain read-only access to the automated review.

The endpoint `/api/analytics/monthly/draft` reads one month at a time. Saving inserts version 1 or updates only the expected version for the signed-in user and month. A conflict keeps the working copy on screen. Copy any unsaved wording before choosing **Load saved version**. There is one current save per month, without a revision archive. Roll back the application independently if needed and retain the draft table.

The November 2026 fixture covers partial lead coverage, a missing year comparison, edited wording, order, exclusions, a changed source and a conflicting save. Run `node --test tests/monthly*.test.mjs` to exercise the report and editor, including the database policies in isolated PostgreSQL. The preview uses `meetingOutline` in `lib/monthly-draft.js`. The PowerPoint exporter uses the same projection, reads coverage from the monthly report and checks for source changes before generating slides. The export requires no additional database changes.
