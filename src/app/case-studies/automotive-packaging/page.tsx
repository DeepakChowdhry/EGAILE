import { fixedMetadata } from '@/lib/search';
import Link from 'next/link';
import { Shell } from '@/components/Site';
import { readContent } from '@/server/content-repository';
import styles from './study.module.css';

export const dynamic = 'force-dynamic';
const path = '/case-studies/automotive-packaging';
export const metadata = fixedMetadata('/case-studies/automotive-packaging');

const chapters = [
  {
    id: 'weld-inspection',
    label: 'Weld inspection',
    heading: 'Checking a weld from the inside',
    problem:
      'What happens when a welder moves from 3 mm stock to a 1 mm part? On the factory floor, the engineer explained how using the same current could burn through the thinner material. The team used to send samples outside for penetration testing.',
    action:
      'EGAILE recommended a microscope for examining prepared weld cross-sections. The team now measures penetration depth, throat thickness and leg lengths on site.',
    result:
      'Engineers can compare a sample with the customer’s specification and return to the workstation to investigate an unexpected reading.',
    photo: 'fabrication.jpg',
    alt: 'Steel sections in the foreground with welding in progress further along the production floor',
    caption:
      'The fabrication floor, where each model has its own fixture to hold parts in position.',
    width: 1024,
    height: 576,
  },
  {
    id: 'transport',
    label: 'Transport',
    heading: 'Which trips justify a company truck?',
    problem:
      'The team described up to three trips a day on a short route and two on a longer one. During a customer shutdown, trucks can sit idle while the company continues to pay its drivers.',
    action:
      'EGAILE advised the manufacturer to consider buying trucks for regular loads. The team uses company vehicles for recurring deliveries and hires outside carriers when demand exceeds capacity.',
    result:
      'The factory can cover a spike in orders without committing to another truck for the quieter months.',
    photo: 'transport.jpg',
    alt: 'A red truck alongside stacks of sheet metal inside the plant',
    caption: 'A view of the loading area during the factory visit.',
    width: 1024,
    height: 576,
  },
  {
    id: 'dispatch',
    label: 'Dispatch tracking',
    heading: 'Keeping track of the next follow-up',
    problem:
      'After a load leaves the factory, staff still need to know which dispatches require attention. The company wanted a way to follow up while continuing to use Tally for its accounts.',
    action:
      'EGAILE implemented a small dispatch tracking tool integrated with Tally. Staff can check the status of a dispatch and see which items still need follow-up.',
    result: 'The team can review pending work alongside its existing accounting process.',
    photo: 'review.jpg',
    alt: 'Team members taking notes beside racks of metal components during the factory visit',
    caption: 'Reviewing the process together on the shop floor.',
    width: 944,
    height: 436,
  },
];

export default async function Page() {
  const { site } = await readContent();
  return (
    <Shell site={site} path="/case-studies/automotive-packaging">
      <article className={styles.study}>
        <div className={styles.hero}>
          <div className={`container ${styles.lead}`}>
            <div className={styles.intro}>
              <p className={styles.tag}>Case study &nbsp; / &nbsp; Automotive packaging</p>
              <h1>
                From the weld
                <br />
                to the truck
              </h1>
              <p className={styles.deck}>
                A single loose component can put a motorcycle at risk in transit. EGAILE worked with
                an Indian steel frame manufacturer on how it checks welds, moves loads and follows
                up after dispatch.
              </p>
              <p className={styles.locations}>
                Faridabad &nbsp; / &nbsp; Gujarat &nbsp; / &nbsp; Lucknow
              </p>
              <a
                className={styles.download}
                href={path + '/EGAILE-automotive-packaging.pdf'}
                download
              >
                Download case study (PDF) <span aria-hidden="true">↓</span>
              </a>
            </div>
            <img
              className={styles.cover}
              src={path + '/frames.jpg'}
              width={1020}
              height={1360}
              alt="Stacks of steel frames made to secure motorcycles during shipment"
              fetchPriority="high"
              loading="eager"
            />
          </div>
        </div>
        <nav aria-label="Case study sections" className={styles.index}>
          <div className="container">
            {chapters.map((c, i) => (
              <a key={c.id} href={'#' + c.id}>
                <span>0{i + 1}</span>
                {c.label}
                <span aria-hidden="true">↓</span>
              </a>
            ))}
          </div>
        </nav>
        {chapters.map((c, i) => (
          <section
            key={c.id}
            id={c.id}
            aria-labelledby={c.id + '-heading'}
            className={styles.chapter}
          >
            <div className={`container ${styles.spread}`}>
              <div className={styles.copy}>
                <p className={styles.tag}>
                  0{i + 1} &nbsp; / &nbsp; {c.label}
                </p>
                <h2 id={c.id + '-heading'}>{c.heading}</h2>
                <p>{c.problem}</p>
                <p>{c.action}</p>
                <p className={styles.result}>{c.result}</p>
              </div>
              <figure>
                <img
                  src={path + '/' + c.photo}
                  alt={c.alt}
                  width={c.width}
                  height={c.height}
                  loading="lazy"
                  decoding="async"
                />
                <figcaption>{c.caption}</figcaption>
              </figure>
            </div>
          </section>
        ))}
        <section className={styles.measures}>
          <div className="container">
            <p className={styles.tag}>Next steps</p>
            <h2>How to measure the difference</h2>
            <p>We recommend tracking three measures across comparable orders and routes.</p>
            <dl>
              <div>
                <dt>Inspection time</dt>
                <dd>Hours from taking a weld sample to reviewing the result.</dd>
              </div>
              <div>
                <dt>Cost per delivery</dt>
                <dd>Full cost per completed trip, including idle time and empty returns.</dd>
              </div>
              <div>
                <dt>Overdue follow-ups</dt>
                <dd>Share of dispatch follow-ups still open after their due date.</dd>
              </div>
            </dl>
          </div>
        </section>
      </article>
      <section className="closing">
        <div className="container closing-inner">
          <div>
            <p className="eyebrow light">TALK TO EGAILE</p>
            <h2>Where does your process slow down?</h2>
          </div>
          <Link className="button white" href="/contact">
            Discuss your factory <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    </Shell>
  );
}
