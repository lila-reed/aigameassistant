/** v2 把截图与经常查询的元数据分离。所有计数与样本改动在同一个事务中更新。 */
export const schema = `
  CREATE TABLE IF NOT EXISTS encoder (id INTEGER PRIMARY KEY CHECK(id = 1), version TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS classifier (
    id INTEGER PRIMARY KEY CHECK(id = 1), model TEXT NOT NULL,
    trainedAt INTEGER NOT NULL, durationMs INTEGER NOT NULL
  );
  CREATE TABLE summary (
    id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL, total INTEGER NOT NULL,
    validation INTEGER NOT NULL, cached INTEGER NOT NULL, multi INTEGER NOT NULL
  );
  INSERT INTO summary VALUES(1, 0, 0, 0, 0, 0);
  CREATE TABLE samples (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
    validation INTEGER NOT NULL DEFAULT 0, feature BLOB
  );
  CREATE INDEX samples_split ON samples(validation, seq);
  CREATE INDEX samples_missing ON samples(seq) WHERE feature IS NULL;
  CREATE TABLE images (seq INTEGER PRIMARY KEY REFERENCES samples(seq) ON DELETE CASCADE, image BLOB NOT NULL);
  CREATE TABLE categories (
    name TEXT PRIMARY KEY NOT NULL, exclusive INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
  );
  CREATE TABLE labels (
    name TEXT PRIMARY KEY NOT NULL, category TEXT NOT NULL DEFAULT '', threshold REAL,
    saved INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0,
    validation INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX labels_position ON labels(position);
  CREATE TABLE membership (
    seq INTEGER NOT NULL REFERENCES samples(seq) ON DELETE CASCADE,
    name TEXT NOT NULL REFERENCES labels(name) ON UPDATE CASCADE,
    validation INTEGER NOT NULL, PRIMARY KEY(seq, name)
  ) WITHOUT ROWID;
  CREATE INDEX by_label ON membership(name, seq);
  CREATE TABLE moments (name TEXT PRIMARY KEY NOT NULL, n INTEGER NOT NULL, vector BLOB NOT NULL);
  CREATE TABLE report (id INTEGER PRIMARY KEY CHECK(id = 1), value TEXT NOT NULL);
  CREATE TABLE reviews (seq INTEGER PRIMARY KEY REFERENCES samples(seq) ON DELETE CASCADE, predicted TEXT NOT NULL);

  CREATE TRIGGER sample_add AFTER INSERT ON samples BEGIN
    UPDATE summary SET total=total+1, validation=validation+NEW.validation,
      cached=cached+(NEW.feature IS NOT NULL),
      multi=multi+(NEW.validation=0 AND instr(NEW.label, char(10))>0);
  END;
  CREATE TRIGGER sample_remove AFTER DELETE ON samples BEGIN
    UPDATE summary SET total=total-1, validation=validation-OLD.validation,
      cached=cached-(OLD.feature IS NOT NULL),
      multi=multi-(OLD.validation=0 AND instr(OLD.label, char(10))>0);
  END;
  CREATE TRIGGER sample_change AFTER UPDATE ON samples BEGIN
    UPDATE summary SET validation=validation+NEW.validation-OLD.validation,
      cached=cached+(NEW.feature IS NOT NULL)-(OLD.feature IS NOT NULL),
      multi=multi+(NEW.validation=0 AND instr(NEW.label, char(10))>0)
        -(OLD.validation=0 AND instr(OLD.label, char(10))>0);
  END;
  CREATE TRIGGER membership_add AFTER INSERT ON membership BEGIN
    UPDATE labels SET count=count+1, validation=validation+NEW.validation WHERE name=NEW.name;
  END;
  CREATE TRIGGER membership_remove AFTER DELETE ON membership BEGIN
    UPDATE labels SET count=count-1, validation=validation-OLD.validation WHERE name=OLD.name;
  END;
  PRAGMA user_version=2;
`;

/** name 仍是旧表和统计量引用的键，title 是同组内唯一的可见名称。 */
export const regionalSchema = `
  ALTER TABLE labels ADD COLUMN title TEXT;
  CREATE UNIQUE INDEX label_title ON labels(category, coalesce(title, name));
  ALTER TABLE categories ADD COLUMN region TEXT;
  CREATE TABLE crops (
    region TEXT NOT NULL, seq INTEGER NOT NULL REFERENCES samples(seq) ON DELETE CASCADE,
    feature BLOB NOT NULL, PRIMARY KEY(region, seq)
  ) WITHOUT ROWID;
  CREATE INDEX crops_by_sample ON crops(seq);
  CREATE TABLE crop_counts(region TEXT PRIMARY KEY, cached INTEGER NOT NULL);
  CREATE TRIGGER crop_add AFTER INSERT ON crops BEGIN
    INSERT INTO crop_counts VALUES(NEW.region,1) ON CONFLICT(region) DO UPDATE SET cached=cached+1;
  END;
  CREATE TRIGGER crop_remove AFTER DELETE ON crops BEGIN
    UPDATE crop_counts SET cached=cached-1 WHERE region=OLD.region;
  END;
  PRAGMA user_version=3;
`;
