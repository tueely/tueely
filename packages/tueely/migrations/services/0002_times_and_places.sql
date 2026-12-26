-- services, migration 0002. For what happens at set times and has places to
-- fill: classes, courses, camps. All of it can be left empty.

-- Who it's for: "Ages 5 to 12", "Beginners".
ALTER TABLE services_items ADD COLUMN audience TEXT NOT NULL DEFAULT '';
-- When it's on, as JSON: [{ id, days, starts, ends, note }]. Days are "mon"
-- to "sun", and times "17:30" by the business's clock.
ALTER TABLE services_items ADD COLUMN times TEXT NOT NULL DEFAULT '[]';
-- Its first and last day, as local dates. NULL for one that's always on.
ALTER TABLE services_items ADD COLUMN starts_on TEXT;
ALTER TABLE services_items ADD COLUMN ends_on TEXT;
-- Whether there's room: open, few, waitlist, full or soon. Empty when
-- there's nothing to say about it.
ALTER TABLE services_items ADD COLUMN availability TEXT NOT NULL DEFAULT '';

-- What the price is for: session, day, week, month, term or year. Also hour
-- or person when price_kind is "from"; by themselves those two are kinds.
ALTER TABLE services_items ADD COLUMN price_unit TEXT NOT NULL DEFAULT '';
-- A line about the price: "Books are included."
ALTER TABLE services_items ADD COLUMN price_note TEXT NOT NULL DEFAULT '';
-- Its other prices, as JSON: [{ id, label, minor, unit }].
ALTER TABLE services_items ADD COLUMN prices TEXT NOT NULL DEFAULT '[]';

-- Where its button leads when the owner chose: a form's page, or an address
-- elsewhere. Empty for booking, the quote form or the contact page,
-- whichever fits.
ALTER TABLE services_items ADD COLUMN button_href TEXT NOT NULL DEFAULT '';
ALTER TABLE services_items ADD COLUMN button_label TEXT NOT NULL DEFAULT '';
