-- reviews, migration 0002. For kind words that came without stars: a letter,
-- an email, a parent at the door. Showing five beside them would be making it
-- up, so these show none. The column from before still holds a number for
-- them, which nothing reads.
ALTER TABLE reviews_reviews ADD COLUMN has_stars INTEGER NOT NULL DEFAULT 1 CHECK (has_stars IN (0, 1));
