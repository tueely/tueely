// Today's bookings and the next few, for the admin's home page.
import { addDays, formatDate, formatTime, localDate, type DashboardContext, type DashboardPart } from "../../core/index.js";
import { bookingCount, listBookings, partyText, todaysBookings } from "./server.js";

export async function bookingsDashboard({ db, site, now }: DashboardContext): Promise<DashboardPart> {
  const { timezone, locale } = site.site;
  const [today, upcoming] = await Promise.all([todaysBookings(db, timezone, now), listBookings(db, "upcoming", timezone, now)]);
  const guests = today.reduce((total, booking) => total + booking.partySize, 0);
  const href = `${site.href("bookings.inbox")}?view=upcoming`;
  const todayDate = localDate(now, timezone);
  const day = (date: string) => (date === todayDate ? site.t("bookings.today") : date === addDays(todayDate, 1) ? site.t("bookings.tomorrow") : formatDate(date, locale));
  return {
    figures: [
      {
        label: site.t("bookings.admin.booked"),
        value: guests > today.length ? partyText(site, guests) : bookingCount(site, today.length),
        ...(guests > today.length ? { note: bookingCount(site, today.length) } : {}),
        href,
      },
    ],
    lists: [
      {
        title: site.t("bookings.admin.next"),
        href,
        empty: site.t("bookings.admin.empty.upcoming"),
        rows: upcoming
          .filter((booking) => Date.parse(booking.startsAt) >= now)
          .slice(0, 6)
          .map((booking) => ({
            id: booking.id,
            title: booking.name,
            detail: [booking.service, booking.partySize > 1 || !booking.service ? partyText(site, booking.partySize) : null].filter(Boolean).join(", "),
            aside: `${day(booking.date)}, ${formatTime(booking.time, locale)}`,
          })),
      },
    ],
  };
}
