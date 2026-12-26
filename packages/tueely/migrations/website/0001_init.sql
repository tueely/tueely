-- Pages the owner writes: about us, privacy, terms, anything else. Each is
-- at /<slug>. The home page's own words are in the setting website.home.
CREATE TABLE website_pages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  -- A line under the title, and what search engines show.
  intro TEXT NOT NULL DEFAULT '',
  -- Markdown.
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  image_alt TEXT NOT NULL DEFAULT '',
  -- Where it's linked: the menu at the top, only the foot of the page, or nowhere.
  place TEXT NOT NULL DEFAULT 'footer' CHECK (place IN ('header', 'footer', 'none')),
  -- Whether the people below are shown under the text.
  shows_people INTEGER NOT NULL DEFAULT 0 CHECK (shows_people IN (0, 1)),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Questions people ask, with the answers. Markdown.
CREATE TABLE website_faqs (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  -- A heading to group them under, such as "Bookings". Empty for none.
  topic TEXT NOT NULL DEFAULT '',
  is_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  -- Also on the home page.
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0
);

-- The people behind the business, for the about page.
CREATE TABLE website_people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- "Head baker".
  role TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  is_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0
);
