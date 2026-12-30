# Email from the site

A site can send two kinds of email:

- **A notice** to whoever runs the place, when something comes in: a message, a booking request, an order, a form. Replying to it writes to the person who sent it.
- **An automatic reply** to that person, in the owner's words: "We've got your message, and we'll answer within a day."

It doesn't send newsletters. The [`newsletter`](FEATURES.md#newsletter) feature keeps a list to use elsewhere.

Everything that comes in is kept in the admin first, and the email goes after that. So an email that gets lost never loses a message.

It's off until a site says which address its email comes from.

## Switch it on

**1. Say which address it comes from.**

```ts
// tueely.config.ts
export default defineConfig({
  // …
  mail: { from: "noreply@example.com" },
});
```

**2. Set up the address with Cloudflare**, in its dashboard, under Compute, then Email Service. The domain's DNS has to be on Cloudflare.

- Under **Email Sending**, choose **Onboard Domain** and pick the domain of the address above.
- Under **Email Routing**, then **Destination Addresses**, add each address that gets notices, such as `hello@example.com`. Cloudflare writes to it, and someone presses the link in that email once. It can be a mailbox anywhere, and nothing about the mailbox changes.

**3. Deploy**, open **Email** in the admin, and press **Send a test**.

A site with [an app folder of its own](OWN-APP.md) also needs `"send_email": [{ "name": "EMAIL" }]` in its `wrangler.jsonc`. For every other one the `tueely` command sees to that.

### What it costs

| To | On Cloudflare's free plan | On its paid plan |
| --- | --- | --- |
| Addresses confirmed as above, so all the notices | Free | Free |
| Anyone else, so the automatic replies | Not possible | 3,000 a month included for the whole account, then US$0.35 for 1,000 |

[Cloudflare's price list](https://developers.cloudflare.com/email-service/platform/pricing/) has the current ones.

## Which address to send from

`from` doesn't have to be on the site's own domain, and doesn't need a mailbox. Notices are answered to the visitor, and automatic replies to the business's own address. So nothing is ever written to `noreply@`.

| Send from | When |
| --- | --- |
| An address on a domain that only sends, such as `noreply@example.net` | The business already has email on its own domain, with Google, Zoho or anyone else. Its records aren't touched at all. One such domain can serve every site in the same Cloudflare account. |
| An address on the business's own domain, `noreply@example.com` | Its name in the address matters more to the owner. Read the next part first. |

The name people see beside the address is the business's, whichever it is.

### On a domain that already has email

Setting a domain up for sending adds records under a name of their own (`cf-bounce`), so email to the business still arrives where it did. One record is for the whole domain, and needs a look:

- `_dmarc` tells the world what to do with email that claims to be from the domain and can't prove it. When a domain has none, Cloudflare adds one that says to refuse it. If the business's own email isn't signed for its domain, what its people write could then be refused too.
- To be safe, add your own `_dmarc` record that says `v=DMARC1; p=none;` before you onboard the domain. Cloudflare leaves one that's there alone. [Cloudflare's guide](https://developers.cloudflare.com/email-service/configuration/domains/) says when to make it stricter.

## What the owner chooses

On the admin's Email page:

- **Where notices go:** up to five addresses. Left empty, it's the business's own, from Business details. A [form](FEATURES.md#forms) can have addresses of its own.
- **Which notices** to get. All of them are on to begin with.
- **Which automatic replies** to send, and what each says, up to 2,000 characters. They're all off to begin with, because they go out in the business's name.
- **Lately:** what was sent in the last 30 days, and why something wasn't.

## Which emails there are

A site has the ones of the features that are on.

| Feature | A notice when | An automatic reply when |
| --- | --- | --- |
| `enquiries` | Someone sends a message or asks for a price | The same |
| `bookings` | Someone asks for a booking | The same, and when staff confirm it or turn it down |
| `events` | Someone signs up | The same |
| `forms` | Someone sends a form | The same. Each form can have words of its own. |
| `jobs` | Someone applies | The same |
| `ordering` | Someone orders | The same, with what they ordered and a link to follow it. With `shipping`, also when it's sent, with the link to the parcel. |
| `reviews` | Someone writes a review | |

They're drawn in the site's own colours, with its name at the top.

## What it's careful about

- **Private answers stay in the admin.** A form's question can be marked private, for health or money. The notice says that there are some, and doesn't have them in it.
- **Nobody can use the site to send junk.** An automatic reply goes to an address nobody has checked, so it never repeats what was typed. It greets someone by name only when what they typed is plainly a name. One address gets at most five a day.
- **A flood of forms can't run up a bill.** A site sends at most 400 emails a day.

## On the test site

The [test site](DEV-AND-PROD.md) writes only to people who have signed in to it. Its messages, orders and bookings are made up, and an address somebody typed there may well be a real person's. The Email page lists the others as not sent, and says why.

## On your own computer

`tueely dev` doesn't deliver anything. The terminal says who each email is for and where it was saved, as a file to open in a browser. The Email page lists it as sent. The test site's rule holds here too, so to see an email to an address, sign in with it first.

## When one doesn't arrive

The Email page says what the mail service answered:

| It says | What to do |
| --- | --- |
| There's nothing to send email with yet | Deploy once more with `mail` in the config (step 1). With an app folder of its own, add `send_email` to `wrangler.jsonc` too. |
| The test site only writes to people who have signed in to it | Sign in there with that address, or try it on the real site |
| It only sends to addresses that were confirmed | Confirm that address (step 2). For automatic replies, the account needs the paid plan. |
| The address emails come from isn't set up | Onboard its domain (step 2). It can take a few minutes, and up to a day. |
| Too many emails today | They start again tomorrow. A new account may send only a few to people whose address isn't confirmed, and more as time goes on. |
| That address didn't take the email | It has a typing mistake, or its mailbox is full or gone |

If it says "Sent" and it isn't there, look in the junk folder.

## Another mail service

A site with [an app folder of its own](OWN-APP.md) can send its email with someone else, by giving the Worker a function for it. It gets the Worker's secrets and returns something with a `send`:

```ts
// workers/app.ts
export default createTueelyHandler({
  config,
  build: () => import("virtual:react-router/server-build"),
  mode: import.meta.env.MODE,
  mail: (env) => ({
    async send({ from, to, subject, text, html, replyTo }) {
      const response = await fetch("https://api.example.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.MAIL_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${from.name} <${from.email}>`, to, subject, text, html, reply_to: replyTo }),
      });
      // What's thrown shows on the Email page.
      if (!response.ok) throw new Error(`The mail service answered ${response.status}.`);
    },
  }),
}) satisfies ExportedHandler<Env>;
```

## In a module of a site's own

A module lists the emails it can send, and they join the Email page. The keys start with its name, and the words are in its vocabulary.

```ts
// modules/tours.ts in the site
export const tours = defineModule({
  name: "tours",
  package: ".",
  mails: [
    { key: "tours.received", to: "business", label: "tours.mail.received", subject: "tours.mail.subject" },
    { key: "tours.reply", to: "visitor", label: "tours.mail.received", subject: "tours.mail.replySubject", text: "tours.mail.replyText" },
  ],
  vocabulary: {
    "tours.title": "Tours",
    "tours.mail.received": "Someone asks for a tour",
    "tours.mail.subject": "{name} would like a tour",
    "tours.mail.replySubject": "We've got your request",
    "tours.mail.replyText": "Thanks for asking. We'll write back with a day.",
  },
});
```

```ts
// In an action, once what was sent is saved:
import { getTueely, sendMail } from "tueely/server";

const tueely = getTueely(context);
sendMail(tueely, "tours.received", { replyTo: email, values: { name }, quote: message });
sendMail(tueely, "tours.reply", { to: email, name });
```

`sendMail` returns at once and sends after the page has been answered. It does nothing when the site has no email or the owner has that one off.
