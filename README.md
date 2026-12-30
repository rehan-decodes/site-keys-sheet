# Site Keys Sheet

**If your web developer vanished tomorrow, what could you still get into?**

Type your domain. The page reads the public records and starts a sheet with 12 rows, one for each key to your website: domain, DNS, hosting, email and so on. You fill in who holds each one. For the rows you can't answer, it writes the message to send.

![A domain is typed, four rows fill in from public records, two rows are answered and the message is copied](docs/media/demo.gif)

**[Open the sheet](https://rehan-decodes.github.io/site-keys-sheet/)**. It's free, there's no account, and it has no place for passwords.

## What you end up with

One printed page. This bakery is invented:

![Printed sheet for an invented bakery with nine of twelve keys known. Hosting, Search Console and backups have empty lines to write on](docs/media/printed.png)

And a message for the three rows that are still empty:

```text
Hi, I am putting our website records in order for sunny-bakery.example. Could you tell me:
1. Which company hosts the site, and can you add me to the account?
2. Is the site in Google Search Console, and can you add me as an owner?
3. Where are the backups kept, how old is the newest one, and how do I get a copy?
Please do not send passwords. An invitation to my own email is best. Thank you.
```

You can also save the sheet as a file and load it again later, export it as a CSV, or download a calendar file with every end date. The calendar gets an entry on the day, one 30 days before and one 7 days before.

## What it looks up, and what it can't know

| It can read | It can't know |
|---|---|
| The company the domain is registered with, and often the end date | Who owns the domain, or whose login it is |
| The name servers | Who can change them |
| The mail provider | Who can add a mailbox |
| The likely host, when nothing stands in front of it | The real host behind Cloudflare, Fastly, Akamai or a similar service. It says "hidden" and tells you to ask |

Each line is marked **public record**, **likely** or **unknown**. When it turns a server name into a company name, a link shows where that name comes from.

I tried it on 20 well-known domains on 30 December 2026. It found the registrar for 17, the end date for 16, and name servers and mail settings for all 20. The host was hidden for 13. For the other 7 it named a likely host or network.

## Endings with no public lookup

Some registries don't offer a lookup that a web page may use. For these the sheet says so and sends you to your last domain invoice. The other rows still fill in.

`.co` `.io` `.us` `.de` `.eu` `.me` `.nz` `.ie` `.za` `.ch` `.it` `.es` `.se` `.jp` `.mx` `.pk` `.at` `.be` `.dk` `.pt` `.gr` `.tr` `.ae` `.sa` `.hk` `.my` `.ph` `.vn` `.cn` `.ru` `.hu` `.ro` `.cl` `.pe`

That's the state of [IANA's list](https://data.iana.org/rdap/dns.json) on 30 December 2026, checked for the endings people use most. The page reads the list fresh, so a new one works the day it's added. A few registries answer without an end date (`.com.au` and `.nl`) or without the company name (`.br`).

## Passwords

There's no password box. If something you type looks like a password or an API key, the row warns you and offers to clear it. It's a guess, so it'll miss some. Keep passwords in a password manager, and use this sheet to write down who has them.

## Privacy

What you type on the sheet stays in the tab until you save a file. The lookup sends this:

| Who | Gets |
|---|---|
| The registry of your ending, and often your registrar | The domain |
| Google's DNS service, or Cloudflare's when Google doesn't answer | The domain |
| RIPE, which keeps public network data | The number address of the site |
| rdap.org, only when IANA's list can't be read | The domain |

Don't want that? Press "Skip, I will fill it in myself" and nothing is sent.

## Run it yourself

You need Node 24.

```bash
git clone https://github.com/rehan-decodes/site-keys-sheet.git
cd site-keys-sheet
npm ci
npm run dev
```

`npm test` runs the checks with invented answers, so it never calls a registry. `npm run live` looks up a few real domains in a real browser, to see if the registries still answer.

## Credits

No package is shipped to your browser. The list of endings like `co.uk` comes from the [Public Suffix List](https://publicsuffix.org), under the Mozilla Public License 2.0. The fonts are Inter and Bricolage Grotesque, under the SIL Open Font License.

## License

MIT. Made by [Rehan Ur Rashid](https://rehanurrashid.com). What each of the 12 keys is for is on [the project page](https://rehanurrashid.com/open-source/website-handover-checklist/), and the way of working behind it is the [Prove and Undo playbook](https://github.com/rehan-decodes/prove-and-undo).
