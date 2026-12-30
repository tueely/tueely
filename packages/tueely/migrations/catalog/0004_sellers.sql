-- catalog, migration 0004. See migrations/core/0001_init.sql for the rules.
--
-- Other shops that sell an item, for its page to link to: a book that's also
-- with a bookseller, or something this business doesn't send itself. A JSON
-- list, '[{"id":"a1","name":"Corner Books","url":"https://example.com/book"}]'.
-- NULL means none.

ALTER TABLE catalog_items ADD COLUMN sellers TEXT;
