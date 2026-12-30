-- blog, migration 0002. What a post is about besides its main topic, which
-- stays in blog_posts.topic_id. It's listed under all of them.
CREATE TABLE blog_post_topics (
  post_id TEXT NOT NULL REFERENCES blog_posts (id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL REFERENCES blog_topics (id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, topic_id)
);
CREATE INDEX blog_post_topics_topic ON blog_post_topics (topic_id);
