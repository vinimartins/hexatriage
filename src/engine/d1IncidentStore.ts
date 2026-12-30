import type { NormalizedIncident } from './sentryWebhook';

export interface IncidentListOptions {
  query?: string;
  limit?: number;
}

export interface IncidentListResult {
  items: NormalizedIncident[];
  total: number;
  limit: number;
}

export interface IncidentStore {
  accept(incident: NormalizedIncident): Promise<{ stored: boolean }>;
  ready(): Promise<void>;
  list(options?: IncidentListOptions): Promise<IncidentListResult>;
  get(sourceEventId: string): Promise<NormalizedIncident | undefined>;
}

export interface IncidentRow {
  source_event_id: string;
  issue_id: string;
  title: string;
  level: string;
  occurred_at: string;
  release: string | null;
  project_id: string | null;
  stack_frames: string;
}

function parseStackFrames(value: string): NormalizedIncident['stackFrames'] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (frame): frame is NormalizedIncident['stackFrames'][number] =>
        Boolean(frame) && typeof frame === 'object' && !Array.isArray(frame)
    );
  } catch {
    return [];
  }
}

export function rowToIncident(row: IncidentRow): NormalizedIncident {
  const incident: NormalizedIncident = {
    schema: 'hexaflow/incident/v1',
    source: 'sentry',
    sourceEventId: row.source_event_id,
    issueId: row.issue_id,
    title: row.title,
    level: row.level,
    occurredAt: row.occurred_at,
    stackFrames: parseStackFrames(row.stack_frames),
  };
  if (row.release) incident.release = row.release;
  if (row.project_id) incident.projectId = row.project_id;
  return incident;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export function createD1IncidentStore(db: D1Database): IncidentStore {
  const accept = async (incident: NormalizedIncident): Promise<{ stored: boolean }> => {
    const result = await db
      .prepare(
        `INSERT INTO incidents (
          source_event_id, issue_id, title, level, occurred_at, release, project_id, stack_frames
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(source_event_id) DO NOTHING`
      )
      .bind(
        incident.sourceEventId,
        incident.issueId,
        incident.title,
        incident.level,
        incident.occurredAt,
        incident.release ?? null,
        incident.projectId ?? null,
        JSON.stringify(incident.stackFrames)
      )
      .run();
    return { stored: (result.meta.changes ?? 0) > 0 };
  };

  const list = async ({
    query = '',
    limit = 50,
  }: IncidentListOptions = {}): Promise<IncidentListResult> => {
    const normalizedQuery = query.trim();
    const where = normalizedQuery
      ? `WHERE title LIKE ? ESCAPE '\\'
          OR issue_id LIKE ? ESCAPE '\\'
          OR source_event_id LIKE ? ESCAPE '\\'
          OR level LIKE ? ESCAPE '\\'
          OR release LIKE ? ESCAPE '\\'
          OR stack_frames LIKE ? ESCAPE '\\'`
      : '';
    const pattern = `%${escapeLike(normalizedQuery)}%`;
    const filters = normalizedQuery ? Array(6).fill(pattern) : [];

    const totalRow = await db
      .prepare(`SELECT COUNT(*) AS total FROM incidents ${where}`)
      .bind(...filters)
      .first<number>('total');
    const rows = await db
      .prepare(
        `SELECT source_event_id, issue_id, title, level, occurred_at, release, project_id, stack_frames
         FROM incidents ${where}
         ORDER BY occurred_at DESC
         LIMIT ?`
      )
      .bind(...filters, limit)
      .all<IncidentRow>();

    return {
      items: rows.results.map(rowToIncident),
      total: Number(totalRow ?? 0),
      limit,
    };
  };

  const get = async (sourceEventId: string): Promise<NormalizedIncident | undefined> => {
    const row = await db
      .prepare(
        `SELECT source_event_id, issue_id, title, level, occurred_at, release, project_id, stack_frames
         FROM incidents WHERE source_event_id = ?`
      )
      .bind(sourceEventId)
      .first<IncidentRow>();
    return row ? rowToIncident(row) : undefined;
  };

  const ready = async (): Promise<void> => {
    await db.prepare('SELECT 1').first();
  };

  return { accept, ready, list, get };
}
