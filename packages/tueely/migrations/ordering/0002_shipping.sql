-- ordering, migration 0002: orders sent by post or a courier. See migrations/core/0001_init.sql for the rules.

-- An order that's sent keeps 'delivery' in `fulfillment`, because SQLite can't
-- add a value to that column's check. What tells it apart is ship_method.

-- The way of sending that was chosen, "Standard". NULL for every other order.
ALTER TABLE ordering_orders ADD COLUMN ship_method TEXT;
-- How long that way was said to take: "3 to 7 working days".
ALTER TABLE ordering_orders ADD COLUMN ship_takes TEXT;
-- Where to, in parts: { line1, line2, city, region, postalCode, country }. `address` has the same on one line.
ALTER TABLE ordering_orders ADD COLUMN ship_to TEXT;

-- Who carries it, the number they know it by, and where to follow it. For a
-- parcel, and for a delivery that somebody else brings.
ALTER TABLE ordering_orders ADD COLUMN carrier TEXT;
ALTER TABLE ordering_orders ADD COLUMN tracking_number TEXT;
ALTER TABLE ordering_orders ADD COLUMN tracking_url TEXT;
