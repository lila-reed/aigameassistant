import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DatasetError } from './catalog.js';

type Profile = { id: number; name: string };
type Photo = { id: string; used: boolean; references: number };

export class Gallery {
  readonly file: string;
  private readonly db: DatabaseSync;

  constructor(directory: string) {
    mkdirSync(directory, { recursive: true });
    this.file = join(directory, 'gallery.sqlite');
    this.db = new DatabaseSync(this.file);
    this.db.exec(`
      PRAGMA foreign_keys=ON;
      PRAGMA busy_timeout=3000;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS profiles(
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE
      );
      INSERT OR IGNORE INTO profiles(id,name) VALUES(1,'默认分类器');
      CREATE TABLE IF NOT EXISTS photos(
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE CHECK(length(id)=64),
        image BLOB NOT NULL,
        createdAt INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS references_map(
        profileId INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
        PRIMARY KEY(profileId,id)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS profiles_by_photo ON references_map(id);
    `);
  }

  profiles(): Profile[] {
    return this.db.prepare('SELECT id,name FROM profiles ORDER BY id').all() as Profile[];
  }

  profile(id: number): Profile {
    const row = this.db.prepare('SELECT id,name FROM profiles WHERE id=?').get(id) as Profile | undefined;
    if (!row) throw new DatasetError('分类器不存在。');
    return row;
  }

  create(name: string): number {
    const value = name.trim();
    if (!value || value.length > 64 || /[\x00-\x1f\x7f]/.test(value)) throw new DatasetError('分类器名称无效。');
    const result = this.db.prepare('INSERT OR IGNORE INTO profiles(name) VALUES(?)').run(value);
    if (!result.changes) throw new DatasetError('分类器名称已存在。');
    return Number(result.lastInsertRowid);
  }

  rename(id: number, name: string): void {
    const value = name.trim();
    if (!value || value.length > 64 || /[\x00-\x1f\x7f]/.test(value)) throw new DatasetError('分类器名称无效。');
    this.profile(id);
    if (!this.db.prepare('UPDATE OR IGNORE profiles SET name=? WHERE id=?').run(value, id).changes) {
      throw new DatasetError('分类器名称已存在。');
    }
  }

  close() { this.db.close(); }
}

export class PhotoStore {
  constructor(private readonly db: DatabaseSync, file: string, private readonly profileId: number) {
    this.db.prepare('ATTACH DATABASE ? AS gallery').run(file);
    const profile = this.db.prepare('SELECT 1 FROM gallery.profiles WHERE id=?').get(profileId);
    if (!profile) throw new DatasetError('分类器不存在。');
    if (!db.prepare('SELECT 1 FROM main.images LIMIT 1').get()) return;
    // 先提交可重复的复制，再移除旧表内容。WAL 模式下跨库提交遇到断电也不会遗失原图。
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const insert = this.db.prepare('INSERT OR IGNORE INTO gallery.photos(id,image,createdAt) VALUES(?,?,?)');
      const link = this.db.prepare('INSERT OR IGNORE INTO gallery.references_map(profileId,id) VALUES(?,?)');
      for (const row of this.db.prepare('SELECT id,image FROM main.samples JOIN main.images USING(seq)').iterate() as Iterable<Record<string, unknown>>) {
        const id = String(row.id);
        insert.run(id, row.image as Uint8Array, Date.now());
        link.run(profileId, id);
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    db.exec('DELETE FROM main.images');
  }

  add(id: string, image: Uint8Array): void {
    this.checkId(id);
    if (!image.byteLength || image.byteLength > 1536 * 1024) throw new DatasetError('图片无效或过大。');
    const digest = createHash('sha256').update(image).digest('hex');
    if (digest !== id) throw new DatasetError('图片摘要不匹配。');
    this.db.prepare('INSERT OR IGNORE INTO gallery.photos(id,image,createdAt) VALUES(?,?,?)')
      .run(id, image, Date.now());
  }

  link(id: string): void {
    this.checkId(id);
    if (!this.db.prepare('SELECT 1 FROM gallery.photos WHERE id=?').get(id)) throw new DatasetError('图库中找不到这张图。');
    this.db.prepare('INSERT OR IGNORE INTO gallery.references_map(profileId,id) VALUES(?,?)').run(this.profileId,id);
  }

  unlink(id: string): void {
    this.checkId(id);
    this.db.prepare('DELETE FROM gallery.references_map WHERE profileId=? AND id=?').run(this.profileId,id);
  }

  image(id: string): Buffer | undefined {
    this.checkId(id);
    const row = this.db.prepare('SELECT image FROM gallery.photos WHERE id=?').get(id);
    return row ? Buffer.from(row.image as Uint8Array) : undefined;
  }

  remove(ids: string[]): void {
    if (!ids.length) return;
    if (ids.length > 1000 || new Set(ids).size !== ids.length) throw new DatasetError('请检查选择的图片数量。');
    for (const id of ids) this.checkId(id);
    const check = this.db.prepare('SELECT 1 FROM gallery.references_map WHERE id=?');
    for (const id of ids) {
      if (check.get(id)) throw new DatasetError('仍有分类器使用所选图片，本次未删除任何图片。');
    }
    const remove = this.db.prepare('DELETE FROM gallery.photos WHERE id=?');
    for (const id of ids) remove.run(id);
  }

  page(offset: number, limit: number, unused: boolean): { total: number; offset: number; limit: number; images: Photo[] } {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 96) {
      throw new DatasetError('图库分页参数无效。');
    }
    const where = unused ? ' WHERE NOT EXISTS (SELECT 1 FROM gallery.references_map r WHERE r.profileId=? AND r.id=p.id)' : '';
    const count = Number(this.db.prepare('SELECT count(*) AS total FROM gallery.photos p' + where)
      .get(...(unused ? [this.profileId] : []))!.total);
    const start = Math.min(offset, Math.floor(Math.max(0, count - 1) / limit) * limit);
    const rows = this.db.prepare(`SELECT p.id,
      EXISTS(SELECT 1 FROM gallery.references_map r WHERE r.profileId=? AND r.id=p.id) AS used,
      (SELECT count(*) FROM gallery.references_map r WHERE r.id=p.id) AS refs
      FROM gallery.photos p${where}
      ORDER BY p.seq DESC LIMIT ? OFFSET ?`).all(this.profileId, ...(unused ? [this.profileId] : []), limit, start);
    return {
      total: count, offset: start, limit,
      images: rows.map(row => ({ id: String(row.id), used: Boolean(row.used), references: Number(row.refs) })),
    };
  }

  private checkId(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new DatasetError('图片标识无效。');
  }
}
