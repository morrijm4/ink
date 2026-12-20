DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE plants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  location TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE waterings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_id INTEGER NOT NULL,
  watered_at INTEGER NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
