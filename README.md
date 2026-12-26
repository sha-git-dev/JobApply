# JobApply

Give it your resume once. JobApply finds jobs that fit, tailors each application to the posting, fills in the forms, and keeps track of where every application stands.

**Try it now: <https://job-apply-three.vercel.app>** — also installable as an app.

The home page and basic tools work without signing in: search jobs, upload a resume, compare skills, prepare built-in drafts and track applications. With accounts enabled, guests use a fresh temporary workspace that never reads older browser profiles and clears on reload or sign-in changes. Sign in to access your saved private information across devices. To recover older browser information, sign in and use Settings → Your data → Import older browser data. To keep a guest draft, download a backup before leaving and restore it after signing in.

The core features work with no AI keys. Run it privately on your own computer, or share a hosted app with private user accounts once Supabase is connected. Until connected, the hosted app keeps each visitor's data in their own browser.

## What it does

- **Reads your resume** (PDF, Word, or text) and turns it into an editable profile, plus the details applications always ask for: work authorization, salary expectations, notice period, links.
- **Searches many job boards at once**, keeps the live remote roles open to the US and Europe, and ranks them by how well they match your skills. Seven free boards work out of the box; more can be switched on in Settings.
- **Imports any posting** from a link or pasted text, for jobs you found elsewhere.
- **Tailors each application**: a fit analysis, a cover letter, a resume re-ordered for the role (saved as a PDF from the browser), and answers to the form's open questions.
- **Fills in application forms** with a small browser extension. It never presses submit — you review and send.
- **Tracks your pipeline** from saved through applied, interviewing, offer, and closed.

## Getting started

**Install the app without building anything:** open [JobApply](https://job-apply-three.vercel.app/) in Chrome or Edge and choose **Install JobApply** when offered, or use the browser's install menu. It gets an icon and opens in its own window. On iPhone or iPad use Safari → Share → Add to Home Screen; on Mac use Safari → File → Add to Dock. Installation help is also available inside the app.

The installed version requires an internet connection and receives the latest version when reopened or reloaded. Use the browser where you already keep your JobApply information; if your device gives the installed app separate storage, move your information with Settings → Your data → backup and restore. Each person keeps their own information. Installation adds no charge.

To run the source on your own computer, you need [Node.js](https://nodejs.org) 22 or newer (the "LTS" download is fine). To check the version you have, run `node --version` in a terminal.

**The easy way**

1. On this page, click the green **Code** button, then **Download ZIP**, and unzip it.
2. Start it:
   - **Windows:** double-click `JobApply.bat`.
   - **macOS or Linux:** open a terminal in the folder and run `sh jobapply.sh`.

The first start installs what it needs, which takes a minute, then opens <http://localhost:3000> in your browser. Keep the window that appears open while you use the app; close it to stop.

**With git**

```bash
git clone https://github.com/sharif-git-dev/JobApply.git
```

```bash
cd JobApply
```

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:3000>.

**First steps in the app**

1. **Profile** — upload your resume and check what was read from it.
2. **Find jobs** — search, then press *Tailor my application* on anything promising.
3. **Applications** — write the materials, open the application, mark it applied.

## Putting it online for other people

The same code can run as a public website or installed app. Connect Supabase for email/password sign-up, sign-in, recovery and private encrypted account data that is available across devices. [Account setup instructions](docs/accounts-setup.md) cover the free project, database migration, email sender and Vercel environment variables. Users can explicitly import their older browser information from Settings; it is never assigned to an account automatically.

The shared deployment has its database and email sender connected, and signup, email confirmation, sign-in and profile persistence have been verified. For a new deployment, browser-storage mode remains available until its own account connection is configured and explicitly activated. Follow the setup guide and test that deployment before inviting users.

**Deploy to Vercel (free plan)**

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. Choose **Add New → Project**, pick this repository, and press **Deploy**. No settings or environment variables are needed; building on Vercel switches website mode on by itself.
3. Share the `.vercel.app` address it gives you.

Every push to `main` redeploys it. Vercel's free plan pauses a project that goes over its limits instead of charging.

**What is different on the website**

| | On your computer | As a website |
| --- | --- | --- |
| Where data lives | The `data` folder | Private account when Supabase is connected; otherwise the visitor's browser |
| AI models | Free hosted, local (Ollama, LM Studio), paid, custom | Free hosted and paid only, each visitor using their own key |
| Form-filling extension | Yes | No |
| Who can reach it | Only this computer | Anyone with the link |

Local models and custom addresses are left out on the website because a server can't reach a model on a visitor's machine, and letting it call any address a visitor types would make it an open relay. Job searches and link imports run on the server, which keeps a short shared cache of job-board results and limits how fast one visitor can call it.

To try website mode on your own machine before deploying:

```bash
npm run dev:hosted
```

## AI models

Cover letters, resume rewrites, fit analysis, form answers and more accurate resume reading are written by an AI model. Without one you get the built-in drafts. Pick any provider on the **Settings** page; each is labelled free or paid there.

| Provider | Tier | What you get |
| --- | --- | --- |
| Ollama | Free, on your computer | Models you have downloaded, unlimited, nothing leaves your machine |
| LM Studio | Free, on your computer | Same, through LM Studio's local server |
| Google Gemini | Free | Free tier with daily limits. Google uses free-tier prompts to improve its products |
| Groq | Free | Free plan with per-minute and per-day limits, very fast |
| OpenRouter | Free | Rotating free models: 50 requests a day, 20 a minute |
| DeepSeek | Paid | Prepaid, roughly 1–2¢ per tailored application |
| Anthropic (Claude) | Paid | Prepaid, under 1¢ per application on Haiku up to 15–25¢ on Opus |
| Custom endpoint | Yours | Any OpenAI-compatible service or server |

Settings can load each provider's current model list and send a test message, so you know a setup works before relying on it. Free allowances and model names change often; the ones above were checked against each provider's documentation in November 2026.

Keys can also be supplied as environment variables: `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `ANTHROPIC_API_KEY`.

### Keeping paid spend under control

For paid providers, JobApply estimates the cost of every request from its token counts and keeps a running total. Before each request it assumes the worst case and refuses to send anything that could take the total past your cap (default **$5**, adjustable in Settings). Free and local models never count towards it. The total is an estimate; the provider's account page has the exact figure.

## Job sources

Every search goes to all the sources that are switched on. Settings lists each one with what it covers and what it costs.

| Source | Tier | Covers |
| --- | --- | --- |
| Remotive, Himalayas, Jobicy, Remote OK, We Work Remotely, Working Nomads | Free, no sign-up | Remote jobs worldwide |
| Arbeitnow | Free, no sign-up | Germany and wider Europe |
| Company watchlist (Greenhouse, Lever, Ashby) | Free, no sign-up | Open roles at companies you follow |
| Adzuna | Free with a key | Local and on-site jobs in 19 countries |
| USAJOBS | Free with a key | US federal government jobs |
| Reed.co.uk | Free with a key | UK jobs |
| Jooble | Free with a key | Worldwide aggregator |
| Google Jobs via SerpApi | 250 free searches a month, then paid | Listings Google gathers from LinkedIn, Indeed, Glassdoor and company sites |

LinkedIn and Indeed have no public job-search API, so they are not connected; use *Add a job yourself → Paste a job* for postings found there.

### What a search keeps

- **Remote by default**, with a choice of *US and Europe*, *US*, *Europe* or *Anywhere*. Most "remote" postings name the countries they can hire in, and JobApply reads that restriction.
- **Live postings only.** Listings older than 60 days are dropped, as are ones a board marks as expired. Roles on a followed company's own careers page are always kept, since those pages list only open roles.
- **Ranked by fit** against your profile, then by how well they answer the search, with a nudge for newer postings.

## The form-filling extension

1. Open `chrome://extensions` in Chrome, Edge, or Brave and turn on **Developer mode**.
2. Click **Load unpacked** and choose this project's `extension` folder.
3. On **Find jobs**, press **Apply** on a job. JobApply saves the job, writes a cover letter, and opens the posting. The extension then fills the form by itself: your details, the cover letter, your resume file, and AI answers to open questions such as "Why do you want to work here?". If the posting has an "Apply" button that opens the form, press it and the form fills in too.
4. Check the fields outlined in green and **press submit yourself**. JobApply never submits for you.

On any other application form you can still click the JobApply icon, pick the job, and press **Fill this page**.

It never overwrites what's already typed, and skips passwords, checkboxes, and anything it isn't sure about. Answering open questions needs an AI model (Settings). If no model is set up, or it isn't running, those questions are left for you. If you uploaded your resume before this feature existed, upload it again so there's a file to attach. JobApply has to be running, because the extension reads your profile from it. The extension only works on the local app, not the online one.

To see it work without a real application, open <http://localhost:3000/autofill-test.html>.

### Test runs (unattended, no submit)

On **Applications → Test runs**, press **Dry-run saved jobs**. While Chrome is open with the extension, it opens one queued job a minute, fills it, and stops before submit. Each result shows up there: *Ready to submit*, *Needs you* (a CAPTCHA, a bot check, or required fields it couldn't fill, named), or *Failed*, with a screenshot. Greenhouse, Lever and Ashby forms are supported; any other site times out after five minutes and is logged as unsupported. The log is `data/runs.jsonl`, screenshots are in `data/shots`. The extension needs access to all sites to take those screenshots.

## Privacy

On your own computer:

- Your resume, profile, applications, and keys are plain JSON files in `data/`. That folder is git-ignored and never leaves your machine.
- The server only accepts connections from this computer, and rejects requests coming from other websites open in your browser.
- Job searches send your search terms to the job sources that are switched on. Importing a link fetches that page.
- When an AI model is in use, your profile and the job description are sent to that provider to generate the text. Nothing is sent otherwise, and a model on your own computer (Ollama, LM Studio) keeps even that local.

With accounts enabled, hosted data is encrypted on the application server and saved per authenticated user in Supabase with row-level security. The server can decrypt it to provide app features; this is not end-to-end encryption. Account backups exclude provider credentials. Without the account connection, the hosted app retains its original browser storage. Keys in the server's own environment are never spent on visitors' behalf.

## What it deliberately doesn't do

It doesn't submit applications on your behalf or scrape sites that forbid it (LinkedIn, Indeed). Mass auto-applying gets accounts banned and applications ignored; the aim here is to make each real application take minutes instead of an hour. For postings on those sites, use *Add a job yourself → Paste a job*.

## Development

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm run build
```

Built with Next.js, TypeScript and Tailwind CSS. AI calls use each provider's OpenAI-style chat API, Ollama's own API for local models, or the Anthropic SDK for Claude. `unpdf` is pinned to 1.7.0, the last release that runs on Node 20; newer ones need Node 22+.

```
src/app/(app)/        pages: home, profile, jobs, applications, settings
src/app/print/        printable resume and cover letter
src/app/api/          route handlers
src/lib/jobs/         source catalog and loaders, region and freshness filters, ranking, link import
src/lib/resume/       resume text extraction and the key-free parser
src/lib/ai/           provider catalog, clients (budget guard, usage tracking), prompts
src/lib/match.ts      keyword match scoring
src/lib/templates.ts  key-free cover letter, fit and resume fallbacks
src/lib/mode.ts       local vs website mode
src/lib/hosted.ts     website mode: browser storage and the request envelope
src/app/api/hosted/   website mode: the single stateless gateway
src/proxy.ts          request guard (localhost-only locally, gateway-only on the website)
extension/            the autofill browser extension
data/                 your data (created on first run, git-ignored)
```

## License

MIT. See [LICENSE](LICENSE).
