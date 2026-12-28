# Billdesk

Billdesk is a helpdesk assistant for electricity bills. Staff add photos of K-Electric, LESCO and IESCO bills. It reads each one, checks the sums, and drafts a reply in English and Urdu that can be edited and copied.

It also runs online, on phones too: [billdesk-pink.vercel.app](https://billdesk-pink.vercel.app/)

## What you need

- Node.js 22 (made and tested on 22.24.0)
- A key for one of Claude, Gemini or OpenAI, to read new bills. The sample bills open without one.

| Package | Version | Used for |
| --- | --- | --- |
| @anthropic-ai/sdk | 1.25.0 | Claude |
| @google/genai | 3.12.0 | Gemini |
| openai | 7.82.1 | OpenAI |
| sharp | 0.35.6 | Turning and resizing photos |
| tesseract.js | 7.0.0 | Finding where a figure is printed, on this computer |
| @tesseract.js-data/eng | 1.0.0 | Its English data |
| preact | 11.3.0 | The screens |
| htm | 3.1.1 | The screens, without a build step |

`package-lock.json` pins everything else.

## Start the app

Run these in this folder:

```bash
npm ci
npm start
```

Open http://localhost:3000.

Add a key in either place:

- **In the app:** choose **Connect AI**, pick a service and a model, and paste the key. It stays in that browser tab until you close it, and goes with each request. The server doesn't keep it.
- **In a file:** `cp .env.example .env`, then set `MODEL_PROVIDER`, `MODEL_NAME` and `API_KEY`. `PORT` and `HOST` are optional.

## Make level1.csv and level2.csv

This needs `.env`, because the command can't use a key typed into the app.

```bash
npm run results -- <folder with the bill photos> --templates <folder with the two template files>
```

For example, with the challenge's test folder next to `source/`:

```bash
npm run results -- ../test/bills --templates ../test/csv
```

With a Claude plan and no key, set `MODEL_PROVIDER=claude-code` instead. The command then runs Claude Code, which must be installed and signed in on this computer. The app itself always needs a key.

The files in `../output` were made this way, with Claude Opus 5.6.

Both files go to `../output`. Use `--out <folder>` to put them somewhere else. Rows, columns and their order come from the templates. A bill that fails gets one more try. If it still can't be read, nothing is written, so a half-finished file can't be mistaken for a complete one.

The app makes the same two files: on the start screen, choose **Make results files** and pick or drop the folder.

## Put it online

`vercel.json` and `api/index.js` run the same app on Vercel. Import the repository there and set **Root Directory** to `source`. Don't add a key: each visitor uses their own, and a key set on Vercel is ignored. The code also reads `VERCEL`, which Vercel sets itself. Photos pass through Vercel to the AI service and are not stored.

## Run the tests

```bash
npm test
```

They need no key and no network.

## How AI is used

**In the app**

- **Reading a bill.** One request to the model you picked (Claude, Gemini or OpenAI) with the photo. It copies what is printed into a fixed set of fields. The default models are Claude Opus 5.6, Gemini 4 Hydrogen and GPT-6.2 Sol.
- **Through Claude Code.** The results command can also send the same prompts and photo to a Claude model through Claude Code, with its tools turned off.
- **A second look.** Only if the sums don't add up, a needed value is missing or the model says a digit is unclear. It gets the photo again with three enlarged parts, and is told what looked odd.
- **Questions that aren't on the standard list.** The model picks the figures and writes the wording. Code does the sums and refuses an answer with a number that isn't on the bill.
- **If a Claude model declines a request**, Anthropic may answer with another Claude model. This is on for the Claude models that support it.
- **Tesseract** runs on this computer and only finds where words are printed, for the highlights on the photo. It never supplies a value.
- No invoice or receipt reading service is used.

The 12 standard questions, all checks, and the dates and amounts in replies use no AI. The prompts are in `ai/read-bill.js` and `ai/ask.js`, and copied to `../trajectory/app-prompts.md`.

**To make it**

Claude Code designed the screens and wrote the code and tests, directed by the author. The conversation is in `../trajectory`.

## Design decisions

- **The model copies, code decides.** Asking a model to read and add up in one go hides its mistakes. Here code turns the copied text into numbers and dates, runs the checks and writes the standard answers, so the same reading always gives the same answer.
- **A mismatch is shown, not fixed.** Some bills print totals that don't add up. Billdesk keeps the printed values and marks the bill **Needs review**.
- **A person settles a doubtful digit.** The app cuts that part out of the photo and shows whether the typed number makes the sum work.
- **The results files use the AI's own reading**, not corrections typed in the app, so anyone can make them again.
- **Private details are left out.** The model is told not to copy names, addresses, or account and meter numbers, and there are no fields for them.
- **Checked for safety.** The server only sends page files, turns away other sites and malformed addresses, only opens real JPG, PNG and WebP photos, and limits how often one visitor can call it on a public site. The security headers are in `vercel.json` and are used on both.
- **Keys belong to the person who typed them.** On a shared site, nobody can use someone else's key.
- **One set of rules.** `core/` is plain code shared by the app, the command and the tests.

How some printed layouts are recorded:

| On the bill | In the results |
| --- | --- |
| IESCO and newer LESCO bills print one "Total Electricity Charges" | One `energy` charge |
| "Subsidies" | A negative `subsidy` charge |
| "Net Electricity Charges" | `total_charges` |
| One "Taxes" amount with no lines | `total_taxes`, with an empty `taxes` list |
| "Total FPA" in the totals column | The fuel adjustment, not a charge line |
| A value that isn't printed | `null`. It is never worked out and passed off as printed |

## Known limits

- The four sample bills open with readings that were checked by hand, so they show the screens, not the AI's accuracy.
- Models can still misread damaged print when the wrong digit doesn't break a sum, such as a month in the usage history. Reading the same photo twice can also give small differences.
- Billdesk can't see payments. "Overdue" only means the due date has passed.
- Highlights depend on Tesseract, so some figures on creased or dark photos get none.
- Bills are kept in this browser, on this computer. There are no accounts and no sharing between staff.
- Anyone who can open the app can use a key set in `.env`, so it only listens on this computer unless you change `HOST`. A key typed into the app is only used by that person's tab.
- The Urdu replies are fixed sentences filled with the bill's figures. Have a fluent speaker read them before sending any to customers.
- Photos must be JPG or PNG, one bill each.

## Folders

| Folder | What is in it |
| --- | --- |
| `core/` | Numbers and dates, checks, answers and the CSV files |
| `ai/` | The three services, the prompts and the photo handling |
| `server/` | The local server and the results command |
| `api/` | The same server, for Vercel |
| `web/` | The screens |
| `samples/` | Four practice bills with private details covered |
| `test/` | The tests |

Fonts and logos belong to others. See [THIRD-PARTY.md](THIRD-PARTY.md).
