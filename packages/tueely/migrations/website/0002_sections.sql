-- What a page has under its text: sections, as JSON. See PageSection in
-- modules/website/section.ts.
ALTER TABLE website_pages ADD COLUMN sections TEXT NOT NULL DEFAULT '[]';

-- "Teachers", "The board". People in the same team are shown together, under
-- its name. Empty for a business where everyone's just the people.
ALTER TABLE website_people ADD COLUMN team TEXT NOT NULL DEFAULT '';
