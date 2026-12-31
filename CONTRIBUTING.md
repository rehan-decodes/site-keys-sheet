# Contributing

The most useful report is a company the page should have named, or named wrongly. Send the mail server or name server as it shows on the sheet, and a link to that company's own help page where the name appears. Without such a page I can't add it, because the sheet says where every name comes from.

To run the tests you need Node 24:

```bash
npm ci
npm test
npx playwright install chromium
npm run test:e2e
```

To add a case:

1. For a mail, DNS or hosting name, add one line with its source to `src/providers.ts` and a test to `tests/lookup.test.ts`.
2. For a registry that answers in its own way, add an invented answer to `tests/rdap.test.ts` and watch it fail first.
3. For a password that wasn't noticed, or a normal note that was, add an invented one to `tests/sheet.test.ts`.

`npm run artifact` puts a version without the lookup into one file, `dist-artifact/index.html`, for a Claude artifact. It shares the rows, the message and the styles with the tool, and the browser tests run on it too.

Use invented domains and people only. `npm run endings` refreshes the list of endings, and `npm run live` checks real registries by hand.

A change that adds a password field, or that guesses a host behind a proxy, won't be merged.
