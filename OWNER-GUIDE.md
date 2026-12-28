# Managing the EGAILE website

## Open your local website

Double-click `Start-EGAILE.cmd` in this folder. Keep the terminal open while reviewing. Open `http://127.0.0.1:3010` and choose **Admin login** in the footer, or open `/admin/login`.

On this configured computer, choose **Continue with Google** and sign in as `deepakchowdhry@gmail.com`. Real Firebase sign-in and your owner role are connected; drafts now persist in Firestore. Public visitors do not need an account. The website itself still runs only on this computer until deployment. Media uploads and enquiry email delivery need further cloud configuration.

A fresh source download starts in the separate local demonstration mode unless Firebase settings and server credentials are configured. Never share credential files to move the project to another computer.

## Change your content

Use Landing hero for the headline, introduction, button, artwork, alternative text and motion. Use Homepage sections to add supported sections, change their content, reorder them or hide them. Use Pages and services to create service, industry, article or standard pages.

New pages begin unpublished. Choose a readable URL slug and complete the title, summary and main content. The supported page template determines the layout. New component designs need technical work.

Site settings holds the menu, contact details, appearance preset and homepage search information. Use a published page path for a menu link. Adding a page and adding its menu link are separate actions.

### About EGAILE and the four-stage approach

In **Homepage sections**, open **Small business ambition. Practical technology.** to change the About introduction, principles, photo URLs, image descriptions and caption. This section also appears on the About page. The current photos are AI-generated workplace illustrations; keep the disclosure unless you replace them with appropriately authorised real photos. Upload replacement buttons require the pending cloud media-storage setup, while existing asset URLs can be edited now.

Open **From a business question to a working improvement.** to edit the four stages. Each item has a title, explanation, takeaways (one per line) and a review checkpoint. This content is shared with the About and Our approach pages. Save, preview and publish using the usual workflow.

## Save preview and publish

1. Save draft. Saving persists the change without changing the public website.
2. Open Preview draft. Select Desktop or Mobile. The preview shows the last saved content, not unsaved typing.
3. For a new page, use Preview saved page inside its editor.
4. Publish changes when the draft is ready. The workspace checks the public content version and reports whether it matches.
5. Open the website and check the page and menu yourself.

If another window has changed the content, your stale save is rejected. Export your current draft from History and recovery before reloading, then compare the changes. Do not repeatedly publish a stale version.

## Recover an incorrect edit

Open History and recovery, select an earlier published revision and restore it to the draft. Preview it, then publish deliberately. Restoring the draft alone does not change the public website. Export a JSON copy before a large editorial change. Import restores content into the editor for review; it does not publish automatically.

## Enquiries

The contact form confirms a request only after storing it. Enquiries lists the latest 100 records visible to your account. The local build may contain a request labelled Synthetic local check; it is test data, not a potential client.

Move enquiries through New, Reviewed, Contacted, Qualified or Unqualified, and Closed. The interface prevents skipping unsupported transitions. Export displayed enquiries downloads that visible set. Keep exported files private. Only an owner can delete records through this version.

If email is not configured or delivery fails, the enquiry remains in the dashboard. A failed task can be requeued after the cause is fixed; process due notifications to try again. The cloud version also has a scheduled recovery worker once it is deployed. A request receipt does not confirm an appointment or engagement.

## More people later

Once Firebase is connected, each person uses their own approved Google account through **Admin login** in the website footer. Visitors browse without logging in. In People and access, the owner grants a role to an existing Firebase Authentication account. Signing in alone does not grant staff permissions. Granting a role does not send an invitation email. Editors work on drafts, publishers can publish, and enquiry operators follow up private requests. You cannot revoke your own owner account from this screen.

The local workspace has one development owner. It does not simulate real Firebase staff accounts. Cloud memberships and revocation must be verified before other staff start using the system.

## When you need help

Record what you tried, the approximate time, the page and any safe error or receipt reference. Do not paste passwords, tokens, private client messages or service-account files into a support conversation. The repository and operating guide let a maintainer diagnose and change the system; automatic support or monitoring is not enabled by this guide.

Ordinary content changes should be possible here without coding. New payment providers, API connections, database/security changes and new page components need technical development and verification.

## Website analytics

Sign in with your owner account at [Admin → Analytics](https://www.egaile.com/admin?tab=analytics). Select Today, 7 days or 30 days. Each period includes today in India. Refresh to load new counts. Daily counts shows exact totals behind the chart.

- Estimated visitors count browsers that permitted analytics. A returning browser is counted once per period. Different devices, privacy settings and clearing browser storage affect the estimate.
- Visitor locations shows estimated visitors and percentage shares by country and city. Use the country filter to narrow the city list. Counts use the first visit in the selected period. Region codes distinguish cities with the same name. Network routing and VPNs can affect accuracy. Unknown includes older visits and locations that the hosting provider could not resolve.
- Browser requests count public page loads including reloads. A page already loaded by the app may display without another request. AI referrals are a subset of these loads with a recognised referring domain.
- AI requests count public pages requested by clients identifying themselves as AI tools. They do not establish that a specific answer cited EGAILE. Search crawlers and unknown clients appear separately.
- Reports start at deployment. There is no import of historical data. Admin, previews, static files, sitemaps and API requests are excluded. The system skips recognised prefetches and signed-in staff sessions.

The dashboard reads private daily totals from the existing database. A public page load normally adds one database write, with an additional write for a consenting browser’s first visit each day. Analytics does not store IP addresses, visitor IDs, query strings, raw user agents or form data. Google Analytics remains independently controlled by its environment settings.

## Business documents

Sign in as an owner and open [Documents](https://www.egaile.com/admin?tab=documents). Choose Invoice, Quotation, Purchase order, Purchase requisition or Bill of materials.

1. Enter the number, dates, company details and items. Use a distinct number for each issued document. GSTIN, references, delivery details, payment instructions, notes and terms are editable. Use **Insert suggested wording** for a short starting point.
2. Enter unit rates in INR before tax. For GST, select **CGST + SGST** or **IGST** and enter the combined percentage for each line. Verify the values and applicable tax treatment before sharing. Leave all rates blank for a quantity-only requisition or BOM.
3. Use **Save draft** for unfinished work. Only owners can reopen drafts. The menu shows the 50 most recent saves first. Use **Load older drafts** for the next 50. **Make a copy** clears the number and dates. Save a separate PDF for your records.
4. Use **Preview PDF** to check the details. **Download PDF** saves a file for sharing. **Email PDF** lets you edit the recipient, subject and message. Download the attached-PDF email draft (.eml) for a compatible mail app or use **Send email** if the site's Resend integration is configured. Direct sending requires confirmation.

PDF previews, downloads and email drafts are generated in the browser. Saving and direct sending are separate actions. None publishes a document on the website. The tool does not verify GST registrations, file returns or register e-invoices.

## Expert talks

1. Sign in as the owner at [Expert talks](https://www.egaile.com/admin?tab=talks) and choose **+ New session**. Add the topic, description, start date and time in India, speaker and expertise. Every session lasts 30 minutes.
2. Use an approved JPG, PNG or WebP speaker portrait up to 8 MB. The upload is cropped to a square. Initials appear when no photo is supplied. Add an optional bio and YouTube preview.
3. Choose **Save draft**, check the preview and publish when ready. The earliest upcoming session is featured automatically. **Unpublish** hides a session and its portrait but retains registrations.
4. Leave the host registration URL blank to collect reservations in EGAILE. Visitors get an on-screen confirmation and a calendar file. For external registration, paste the provider's public signup page. Manage those bookings with the provider. Never paste a private meeting link in a public field.
5. Before opening bookings, enter a **Private meeting link** or a **YouTube Live** URL. With email enabled, guests who reserve through EGAILE receive the link on registration and a reminder 15 minutes before the session. Registrations within 15 minutes receive one confirmation. Time and joining link changes trigger updated details. While sending is disconnected, use **Prepare invitation** to send from your own email app.
6. Close bookings, add or filter guests, update attendance and export the current list as CSV. Keep registration data private. Remove guest records when no longer needed. Unpublish and remove registrations before deleting a session. The current limits are 200 stored sessions and 1,000 guest records per session.
7. Add a YouTube recording and save the live update. The replay is shown after the session ends. For a past talk, enter its original date and time.

Private discussion requests and topic suggestions use the same enquiry channel as the rest of the website. In email mode visitors must send the draft from their mail app. These requests do not reserve seats.


### Automatic email setup

Use a verified Resend sender. In Vercel, set a sensitive, production-only `TALK_RESEND_API_KEY` with sending access scoped to the verified domain. Set `TALK_NOTIFICATION_FROM` if the sender differs from Support@egaile.com. Redeploy to apply changes. These settings apply only to Expert Talks. Existing shared `RESEND_API_KEY` and `NOTIFICATION_FROM` are fallbacks. Do not put keys in the repository or browser code.

Under **Expert talks**, click **Check queue**, wait a few seconds and refresh to see the last successful check. This checks Vercel Queues and database access without sending a message. It does not check the sender. Review **Manage registrations** to see accepted messages, scheduled reminders and errors. After reconnecting a sender, use **Retry pending emails** on each upcoming event to pick up missed registrations. Accepted messages are skipped. Check Resend for inbox delivery or bounces.

Unpublish the session or cancel/remove a registration to stop its future messages. Closing new registrations keeps reminders active for existing guests. External booking providers handle their own emails. Manual additions to published, upcoming EGAILE sessions trigger email too.
