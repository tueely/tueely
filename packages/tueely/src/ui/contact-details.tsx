// Address with a directions link, phone and email, each only if the site has it. From getSiteData's contact.
import type { ReactNode } from "react";
import type { ContactView } from "../core/index.js";
import { IconMail, IconMapPin, IconPhone } from "./icons.js";
import { EmailText } from "./unbroken.js";

export interface ContactDetailsProps {
  readonly contact: ContactView;
  readonly className?: string;
}

export function ContactDetails({ contact, className }: ContactDetailsProps) {
  const { address, phone, email } = contact;
  const link = "tap-box font-semibold underline-offset-4 hover:underline";
  return (
    <address className={`text-[0.9375rem] not-italic leading-relaxed ${className ?? ""}`}>
      <dl className="grid gap-5">
        {address ? (
          <Row icon={<IconMapPin />} label={address.label}>
            <span className="block">{address.text}</span>
            <a href={address.mapUrl} target="_blank" rel="noopener noreferrer" className={link}>
              {address.directions}
            </a>
          </Row>
        ) : null}
        {phone ? (
          <Row icon={<IconPhone />} label={phone.label}>
            <a href={phone.href} className={link}>
              {phone.text}
            </a>
          </Row>
        ) : null}
        {email ? (
          <Row icon={<IconMail />} label={email.label}>
            <a href={email.href} className={`${link} wrap-anywhere`}>
              <EmailText>{email.text}</EmailText>
            </a>
          </Row>
        ) : null}
      </dl>
    </address>
  );
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3.5">
      <span className="mt-0.5 opacity-60">{icon}</span>
      <div className="min-w-0">
        <dt className="sr-only">{label}</dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}
