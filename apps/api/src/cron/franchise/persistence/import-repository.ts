import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import { DatabaseService } from '../../../database/database.service';
import type { FranchiseDataset } from '../franchise-collector.service';
import { fieldColumn, importColumns, importDefinitions, sameSource, type ImportRow, type SourceValue } from './import-records';

export type ImportDb = Kysely<Record<string, never>>;
export interface ImportCounts {
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
}
export type BrandConflict = { identity: string; fields: string[]; reason: 'source' | 'stored' | 'visibility' };

const legacyHash = (value: string) => createHash('sha256').update(value).digest();

@Injectable()
export class FranchiseImportRepository {
  constructor(private readonly database: DatabaseService) {}

  async withLock<T>(work: (db: ImportDb) => Promise<T>): Promise<T | undefined> {
    return this.database.db.connection().execute(async db => {
      // 동일 DB의 가져오기는 API 요청부터 커밋까지 한 연결의 잠금으로 직렬화한다.
      const lock = sql`SHA2(CONCAT('opendamoa:franchise-import:', DATABASE()), 256)`;
      const result = await sql<{ acquired: number | null }>`SELECT GET_LOCK(${lock}, 0) AS acquired`.execute(db);
      if (result.rows[0]?.acquired === 0) return undefined;
      if (result.rows[0]?.acquired !== 1) throw new Error('Import lock unavailable');
      try {
        await sql`
          UPDATE franchise_sync_logs SET status = 'failed', finished_at = UTC_TIMESTAMP(6),
            error_message = '이전 실행 중단'
          WHERE status = 'running'
        `.execute(db);
        return await work(db);
      } finally {
        await sql`SELECT RELEASE_LOCK(${lock})`.execute(db);
      }
    });
  }

  async start(db: ImportDb, dataset: FranchiseDataset, year: string, ids: string[], scheduleDate: string | null): Promise<string> {
    const result = await sql`
      INSERT INTO franchise_sync_logs (dataset, reporting_year, requested_ids, status, started_at, schedule_date)
      VALUES (${dataset}, ${year}, ${ids.length ? JSON.stringify(ids) : null}, 'running', UTC_TIMESTAMP(6), ${scheduleDate})
    `.execute(db);
    if (!result.insertId) throw new Error('Import log unavailable');
    return String(result.insertId);
  }

  async finish(db: ImportDb, id: string, year: string, status: 'success' | 'empty' | 'failed', counts: ImportCounts, error: string | null) {
    const updated = await sql`
      UPDATE franchise_sync_logs SET status = ${status}, reporting_year = ${year}, fetched_count = ${counts.fetched},
        inserted_count = ${counts.inserted}, updated_count = ${counts.updated},
        unchanged_count = ${counts.unchanged}, error_message = ${error}, finished_at = UTC_TIMESTAMP(6)
      WHERE idx = ${id} AND status = 'running'
    `.execute(db);
    if (updated.numAffectedRows !== 1n) throw new Error('Import log update failed');
  }

  async save(db: ImportDb, dataset: FranchiseDataset, year: string, rows: ImportRow[], ids: string[]) {
    const isBrand = dataset === 'brands';
    const table = sql.table(importDefinitions[dataset].table);
    const names = importColumns(dataset);
    const columns = names.map(column => sql.ref(column));
    const definition = importDefinitions[dataset];
    const identityPositions = definition.identity.map(field => names.indexOf(fieldColumn(field)));
    const scope = ids.length ? sql`AND ${sql.ref(dataset === 'headquarters' ? 'jnghdqrtrs_mnno' : 'brand_mnno')}
      IN (${sql.join(ids)})` : sql``;
    const existing = await sql<Record<string, SourceValue> & { row_id: string }>`
      SELECT CAST(idx AS CHAR) AS row_id, ${sql.join(columns)} FROM ${table}
      WHERE reporting_year = ${year} ${scope} FOR UPDATE
    `.execute(db);
    const byIdentity = new Map<string, { idx: string; values: SourceValue[] }>();
    const storedConflicts = new Map<string, Set<string>>();
    for (const row of existing.rows) {
      // mysql2가 반환하는 BIGINT의 전달 형식을 정규화한 뒤 원본 값만 비교한다.
      const values = names.map((name, index) =>
        index >= definition.text.length && row[name] !== null ? Number(row[name]) : row[name]);
      const identity = JSON.stringify(identityPositions.map(index => values[index]));
      const previous = byIdentity.get(identity);
      if (isBrand && previous) {
        const fields = storedConflicts.get(identity) ?? new Set<string>();
        definition.text.forEach((field, index) => { if (previous.values[index] !== values[index]) fields.add(field); });
        storedConflicts.set(identity, fields);
      } else {
        byIdentity.set(identity, { idx: row.row_id, values });
      }
    }
    const visibility = new Map<string, { year: string; values: Set<number> }>();
    if (isBrand && rows.some(row => !byIdentity.has(row.key))) {
      const history = await sql<{ brand_mnno: string; brand_nm: string; reporting_year: string; is_visible: number }>`
        SELECT brand_mnno, brand_nm, reporting_year, is_visible FROM franchise_brands
        WHERE reporting_year <> ${year} ORDER BY reporting_year DESC FOR UPDATE
      `.execute(db);
      for (const row of history.rows) {
        const key = JSON.stringify([row.brand_mnno, row.brand_nm]);
        const latest = visibility.get(key);
        if (!latest) visibility.set(key, { year: row.reporting_year, values: new Set([row.is_visible]) });
        else if (latest.year === row.reporting_year) latest.values.add(row.is_visible);
      }
    }
    const conflicts: BrandConflict[] = [];
    const counts = { inserted: 0, updated: 0, unchanged: 0 };
    for (let offset = 0; offset < rows.length; offset += 250) {
      const batch = rows.slice(offset, offset + 250);
      const newRows: ImportRow[] = [];
      for (const row of batch) {
        const conflict = storedConflicts.get(row.key);
        if (conflict) {
          conflicts.push({ identity: row.key, fields: [...conflict].sort(), reason: 'stored' });
          continue;
        }
        const prior = byIdentity.get(row.key);
        if (!prior) {
          if ((visibility.get(row.key)?.values.size ?? 0) > 1) {
            conflicts.push({ identity: row.key, fields: ['is_visible'], reason: 'visibility' });
            continue;
          }
          newRows.push(row);
        } else if (sameSource(prior.values, row.values)) {
          counts.unchanged++;
        } else {
          const assignments = columns.map((column, index) => sql`${column} = ${row.values[index]}`);
          if (isBrand) assignments.push(sql`content_hash = ${legacyHash(JSON.stringify(row.values))}`);
          await sql`
            UPDATE ${table} SET ${sql.join(assignments)}, updated_at = UTC_TIMESTAMP(6)
            WHERE idx = ${prior.idx}
          `.execute(db);
          counts.updated++;
        }
      }
      if (newRows.length) {
        // 기존 연도별 저장과 필수 해시 열을 유지한다. 중복 판정과 변경 비교에는 원본 필드만 사용한다.
        const brandColumns = isBrand ? sql`, source_key, content_hash, is_visible` : sql``;
        const values = newRows.map(row => sql`(
          ${sql.join([year, ...row.values])}, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
          ${isBrand ? sql`, ${legacyHash(row.key)}, ${legacyHash(JSON.stringify(row.values))},
            ${visibility.get(row.key)?.values.values().next().value ?? 1}` : sql``}
        )`);
        await sql`
          INSERT INTO ${table} (reporting_year, ${sql.join(columns)}, created_at, updated_at${brandColumns})
          VALUES ${sql.join(values)}
        `.execute(db);
        counts.inserted += newRows.length;
      }
    }
    return { ...counts, conflicts };
  }

  async fetched(db: ImportDb, dataset: FranchiseDataset, year: string, ids: string[]) {
    if (!ids.length) return;
    const targets = ids.map(id => sql`(${dataset}, ${id}, ${year}, UTC_TIMESTAMP(6))`);
    await sql`
      INSERT INTO franchise_refresh_jobs (dataset, source_id, reporting_year, last_fetched_at)
      VALUES ${sql.join(targets)}
      ON DUPLICATE KEY UPDATE last_fetched_at = UTC_TIMESTAMP(6), requested_at = NULL, retry_after_at = NULL
    `.execute(db);
  }
}
