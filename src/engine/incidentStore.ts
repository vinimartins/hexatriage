import { constants } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { NormalizedIncident } from './sentryWebhook';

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

const MAX_INDEXED_INCIDENTS = 100_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseStoredIncident(value: unknown): NormalizedIncident | undefined {
  if (
    !isRecord(value) ||
    value.schema !== 'hexaflow/incident/v1' ||
    value.source !== 'sentry' ||
    typeof value.sourceEventId !== 'string' ||
    !/^[a-f\d]{32}$/i.test(value.sourceEventId) ||
    typeof value.issueId !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.level !== 'string' ||
    typeof value.occurredAt !== 'string' ||
    Number.isNaN(Date.parse(value.occurredAt)) ||
    !Array.isArray(value.stackFrames)
  ) {
    return undefined;
  }
  return value as unknown as NormalizedIncident;
}

export function createJsonlIncidentStore(filePath: string): IncidentStore {
  const absolutePath = path.resolve(filePath);
  const incidents = new Map<string, NormalizedIncident>();
  let loaded: Promise<void> | undefined;
  let writeQueue = Promise.resolve();

  const loadExisting = async (): Promise<void> => {
    if (!loaded) {
      loaded = (async () => {
        let file;
        try {
          file = await open(absolutePath, constants.O_RDONLY | constants.O_NOFOLLOW);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
          throw error;
        }

        const input = file.createReadStream({ encoding: 'utf8' });
        const lines = createInterface({ input, crlfDelay: Infinity });
        let lineNumber = 0;
        try {
          for await (const line of lines) {
            lineNumber += 1;
            if (!line.trim()) continue;
            let parsed: unknown;
            try {
              parsed = JSON.parse(line);
            } catch {
              throw new Error(`Incidents JSONL inválido na linha ${lineNumber}.`);
            }
            const incident = parseStoredIncident(parsed);
            if (!incident) {
              throw new Error(`Registro de incidente inválido na linha ${lineNumber}.`);
            }
            incidents.set(incident.sourceEventId, incident);
            if (incidents.size > MAX_INDEXED_INCIDENTS) {
              throw new Error(
                `O spool excede ${MAX_INDEXED_INCIDENTS} incidentes; arquive-o antes de reiniciar.`
              );
            }
          }
        } finally {
          lines.close();
          input.destroy();
        }
      })().catch((error: unknown) => {
        loaded = undefined;
        throw error;
      });
    }
    await loaded;
  };

  const accept = (incident: NormalizedIncident): Promise<{ stored: boolean }> => {
    const operation = writeQueue.then(async () => {
      await loadExisting();
      if (incidents.has(incident.sourceEventId)) return { stored: false };
      if (incidents.size >= MAX_INDEXED_INCIDENTS) {
        throw new Error(
          `O spool atingiu ${MAX_INDEXED_INCIDENTS} incidentes; arquive-o antes de continuar.`
        );
      }

      await mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o700 });
      const flags =
        constants.O_CREAT |
        constants.O_WRONLY |
        constants.O_APPEND |
        constants.O_NOFOLLOW;
      const file = await open(absolutePath, flags, 0o600);
      try {
        await file.chmod(0o600);
        await file.writeFile(`${JSON.stringify(incident)}\n`, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }

      incidents.set(incident.sourceEventId, incident);
      return { stored: true };
    });
    writeQueue = operation.then(
      () => undefined,
      () => undefined
    );
    return operation;
  };

  const list = async ({
    query = '',
    limit = 50,
  }: IncidentListOptions = {}): Promise<IncidentListResult> => {
    await writeQueue;
    await loadExisting();
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const matches = [...incidents.values()]
      .filter((incident) => {
        if (!normalizedQuery) return true;
        return [
          incident.title,
          incident.issueId,
          incident.sourceEventId,
          incident.level,
          incident.release ?? '',
          ...incident.stackFrames.map((frame) => frame.file ?? ''),
        ].some((field) => field.toLocaleLowerCase().includes(normalizedQuery));
      })
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
    return {
      items: matches.slice(0, limit),
      total: matches.length,
      limit,
    };
  };

  const get = async (sourceEventId: string): Promise<NormalizedIncident | undefined> => {
    await writeQueue;
    await loadExisting();
    return incidents.get(sourceEventId);
  };

  const ready = async (): Promise<void> => {
    await writeQueue;
    await loadExisting();
  };

  return { accept, ready, list, get };
}
