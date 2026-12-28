import { fixedMetadata } from '@/lib/search';
import { readContent } from '@/server/content-repository';
import { Shell } from '@/components/Site';
export const dynamic = 'force-dynamic';
export const metadata = fixedMetadata('/privacy', false);
export default async function Page() {
  const { site } = await readContent();
  return (
    <Shell site={site} path="/privacy">
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">EGAILE / YOUR INFORMATION</p>
          <h1>Privacy information.</h1>
          <p className="page-summary">
            How EGAILE handles enquiries and measures visits to public pages.
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container rich-content narrow">
          <h2>Enquiry information</h2>
          <p>
            The form records the name, email, organisation, message, optional country, service,
            industry and process area, acknowledgement version and source page in the application’s
            private database.
          </p>
          <h2>Access and purpose</h2>
          <p>
            Authorised team members can review enquiries for follow-up. The owner can export and
            delete them.
          </p>
          <h2>Expert talks</h2>
          <p>
            When you reserve a seat with EGAILE, we store your name, email, optional company, chosen
            session and registration status. We use these details for confirmations, joining links,
            schedule changes, a pre-session reminder and attendance. When automatic email is
            enabled, Resend processes your email address and the session details to send these
            messages. A short-lived counter limits repeat submissions. Please keep confidential
            information out of requests. To cancel or request deletion, email{' '}
            <a href="mailto:Support@egaile.com">Support@egaile.com</a>.
          </p>
          <p>
            Some talks use an external registration provider. Its privacy terms apply on its
            website. YouTube videos load only when you choose to play them. Private talk requests
            may open your email app for you to review and send.
          </p>
          <h2>Public page requests</h2>
          <p>
            We count requests by day, page and browser or crawler category. We also count referrals
            from recognised AI services. These totals contain no IP addresses, individual
            identifiers, full referrers, search terms, browser strings or form details. They are
            separate from optional visitor measurement.
          </p>
          <h2>Visitor preferences</h2>
          <p>
            If you allow analytics, this browser remembers the day you last visited. Once per day it
            sends the number of days since your last visit, capped at 30, so we can estimate the
            number of different browsers. A first visit is grouped with visits after 30 days. With
            your permission, we also count visitors by approximate country and city. Our hosting
            provider, Vercel, estimates the location from your network address. The report stores
            group totals, without your IP address, GPS coordinates or a visitor ID. When enabled,
            Google Analytics also measures public page views with your permission. You can decline
            without affecting browsing. Choosing Decline analytics in Cookie preferences removes the
            visit day. Your choice is used for up to 180 days.
          </p>
          <p>
            The private dashboard uses a separate sign-in cookie that expires after eight hours. For
            questions, email <a href="mailto:Support@egaile.com">Support@egaile.com</a>.
          </p>
        </div>
      </section>
    </Shell>
  );
}
