-- core, migration 0003: two more roles on the team. See 0001_init.sql for the rules.

-- Editors run the website and writers write for it. They're named here, with
-- 'driver' in the role column, whose CHECK only knows the first four roles.
-- NULL for everyone else: their role is the role column's.
ALTER TABLE core_staff ADD COLUMN level TEXT;
