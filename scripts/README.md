# scripts/

> **Status:** Living · Maintenance tools for the project, not part of the app. Last updated Dec 29, 2026.

| Script | What it does |
|---|---|
| `hardcover-pull-tags.mjs` | Re-pulls the full Hardcover tag list into `hardcover-tags-gt100.json` (step 1 of refreshing the tag list). Needs `HARDCOVER_API_TOKEN`. |
| `check-tag-exclusions.mts` | Runs `hardcover-tags-gt100.json` through `lib/engine/sources/hardcover/tagExclusions.ts` and reports what's excluded and kept (step 2). Run with `npx tsx scripts/check-tag-exclusions.mts` (it uses extensionless imports). |
| `hardcover-tags-gt100.json` | The full Hardcover tag-category list (count > 100). `lib/engine/sources/hardcover/tagVocabulary.ts` is generated from it. Don't delete. |
| `capture-anthropic-requests.mjs` | Dev-only preload that records every request sent to the Anthropic API, to see exactly what the model receives. Writes to `.local/`. |
| `books-setup.mts` | Sets up the hosted book database: applies new migrations, makes the two limited logins, saves their addresses in `.env.local`, then proves what each can and can't do. Safe to run again, and it's also the check to run after any database change. Never prints an address or password. The command is at the top of the file. |
| `browse-books.mts` | Makes `.local/browse-books.html`, a private page for looking through 20 real books as the database holds them, as a book or as raw rows, with a place for notes. Free; uses what `catalog-gaps.mts` and the tag trial already saved. The page itself is `browse-books.html`. Its output holds other people's descriptions: never share or commit it. |
| `catalogRecords.ts` | The simple merge of two catalogs' records into one book, shared by the two scripts above and below. Replaced by the pipeline (index stage 4). |
| `catalog-gaps.mts` | How complete real catalog records are: looks up the tag trial's 80 books (free), counts how often each fact is there, and saves them into an in-memory copy of the database. Prints counts, never titles. The command is at the top of the file. |
| `hc-single-book-lookup.mjs` | Shows what Hardcover's API returns for one book ID. |
