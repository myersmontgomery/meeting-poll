# Meeting Poll: collect, poll, spread, report

A small web app for public meetings. Attendees scan a QR code, give their name and contact info, answer a short neutral poll, and get a personal link to send to others. The organizer publishes aggregate results and prints a report for the decision-makers.

This first deployment covers the Louisiana Public Service Commission's data center decisions. To reuse it for another issue, edit `config.js` and add a new row to `polls`.

| Page | Who uses it | What it does |
|---|---|---|
| `index.html` | Public | Collects name/email/phone/ZIP/parish, runs the poll, asks about consents, then shows share links and a "suggest someone" form |
| `results.html` | Public | Shows aggregate results only, and only after you publish them |
| `qr.html` | You | A printable sign with a QR code. Use `qr.html?src=table1` to see which sign people came from |
| `admin.html` | You | Sign in by email link. Open or close the poll, publish results, export CSVs, print the Commissioner report |

## Privacy and security (already built in)
- The public cannot read any table. Only three database functions are exposed.
- Results are aggregates only. Comments never appear publicly. Parishes with fewer than 5 respondents are grouped together.
- Each email or phone number can respond once.
- A hidden honeypot field drops bot submissions.
- CSV exports block spreadsheet formula injection.
- No outside scripts are loaded; the libraries are in `vendor/`.

## Setup (about 30 minutes)
1. **Supabase** (free tier): create a project at supabase.com. Open SQL Editor, paste `supabase/schema.sql`, change the admin email on the last line to yours, and click Run.
2. In Supabase, go to **Authentication → URL Configuration** and add your site URL (step 4) to the allowed redirect URLs.
3. Edit `config.js`:
   - `supabaseUrl` and `supabaseAnonKey` (Project Settings → API)
   - `organizer` and `organizerContact` (required, shown on every page)
   - Commissioner emails in `recipients` (verify at lpsc.louisiana.gov)
   - Optionally `discussionUrl`
4. **GitHub Pages**: create a repo, push this folder, then go to Settings → Pages → Deploy from branch `main` / root. Your site will be at `https://<user>.github.io/<repo>/`.
5. Open `qr.html` on the live site and print it.
6. Before the meeting, submit one test response, check it in `admin.html`, then delete the test row in Supabase (Table Editor → participants).

## Meeting-day checklist
- [ ] Print QR signs. Make extra copies for seats and the sign-in table.
- [ ] Have a tablet or phone ready for people who don't scan.
- [ ] Keep the poll **closed to the public results** until after the meeting (default).
- [ ] After the meeting: Close poll → Publish results → Print Commissioner report (save as PDF) → email it to the recipients.

## Timing (decide before the meeting)
News reports place the final vote on Entergy's seven new gas plants for Meta's Richland Parish data center at the Commission's December meeting (reported as December 16). Earlier reporting said November 18, so confirm on the LPSC agenda.
- **If you attend before the vote:** collect responses, close the poll, and deliver the report before the vote. Submitting it as written public comment in the docket puts it in the official record.
- **If you attend the vote meeting:** the report reaches the Commission after the decision. It is still useful for the two Commissioners-elect, who take office in January 2027, and for any rehearing or follow-on dockets. It also gives you a contact list you can reach again.

## Compliance notes
- **Texting:** the form records the exact consent wording and timestamp for each opt-in. Before sending any text, use a provider (Twilio or similar), complete 10DLC registration, and honor STOP. Text only people with `sms_opt_in = true`.
- **Email:** send future-poll emails only to `email_opt_in = true`, and include an unsubscribe line.
- **Suggested contacts:** these people did not opt in. Contact each of them at most once and identify who suggested them.
- **Retention:** decide how long to keep personal data and say so if asked. Exports are personal data, so store them privately.

## Not built yet (next phase)
- Automatic sending of email and text (currently CSV exports to use with your email or SMS tool)
- Mapping parish to PSC district, so results can be broken down for each Commissioner's own district. Some parishes are split across districts, so this needs the official district map.
- Spanish and Vietnamese versions of the form
- Multiple polls in one deployment, using a poll picker based on `polls.id`
