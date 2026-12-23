-- bookings, migration 0002. See migrations/core/0001_init.sql for the rules.

-- What it's for, as the guest chose it: "Colour and cut". NULL when the site has no list of services.
-- The name is kept, not the service's id, so an old booking still says what it was for.
ALTER TABLE bookings_requests ADD COLUMN service TEXT;
