// The contact and quote pages look alike: the form, and how to reach the
// business some other way beside it.
import type { ReactNode } from "react";
import type { ContactView, HoursView } from "../../core/index.js";
import { ContactDetails, HoursTable, OpenStatus, PageHeader } from "../../ui/index.js";

export interface EnquiryPageFrameProps {
  readonly title: string;
  readonly intro: string;
  readonly note?: string;
  readonly findUs: string;
  readonly contact: ContactView | null;
  readonly hours: HoursView | null;
  readonly children: ReactNode;
}

export function EnquiryPageFrame({ title, intro, note, findUs, contact, hours, children }: EnquiryPageFrameProps) {
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={title} intro={intro} />
      <div className="site-width grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-x-24">
        <div className="max-w-3xl">{children}</div>
        <aside className="grid gap-10">
          {note ? <p className="whitespace-pre-line rounded-card bg-primary-soft p-6 text-[0.9375rem] leading-relaxed">{note}</p> : null}
          {contact ? (
            <section aria-label={findUs}>
              <h2 className="display-sm mb-5">{findUs}</h2>
              <ContactDetails contact={contact} />
            </section>
          ) : null}
          {hours ? (
            <section aria-label={hours.title}>
              <OpenStatus status={hours.status} className="mb-3" />
              <HoursTable hours={hours} className="max-w-none!" />
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
