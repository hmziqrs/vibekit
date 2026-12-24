CREATE VIRTUAL TABLE search_index USING fts5(entity_type, entity_id, title, content, metadata, content='search_content', content_rowid='id', tokenize='porter unicode61');
--> statement-breakpoint
CREATE TRIGGER search_content_ai AFTER INSERT ON search_content BEGIN
  INSERT INTO search_index (rowid, entity_type, entity_id, title, content, metadata) VALUES (new.id, new.entity_type, new.entity_id, new.title, new.content, new.metadata);
END;
--> statement-breakpoint
CREATE TRIGGER search_content_ad AFTER DELETE ON search_content BEGIN
  INSERT INTO search_index (search_index, rowid, entity_type, entity_id, title, content, metadata) VALUES ('delete', old.id, old.entity_type, old.entity_id, old.title, old.content, old.metadata);
END;
--> statement-breakpoint
CREATE TRIGGER search_content_au AFTER UPDATE ON search_content BEGIN
  INSERT INTO search_index (search_index, rowid, entity_type, entity_id, title, content, metadata) VALUES ('delete', old.id, old.entity_type, old.entity_id, old.title, old.content, old.metadata);
  INSERT INTO search_index (rowid, entity_type, entity_id, title, content, metadata) VALUES (new.id, new.entity_type, new.entity_id, new.title, new.content, new.metadata);
END;
