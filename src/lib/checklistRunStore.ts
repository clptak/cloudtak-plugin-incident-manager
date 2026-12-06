/**
 * Saves checklist runs on the incident's MGMT DataSync (#18), with the rest of
 * the incident data and the same conflict handling.
 */
import type { ActiveMission } from '../composables/useIncident.ts';
import { loadSchemaSubscription, schemaMissionToken } from './incidentSubscription.ts';
import { loadMissionSchema, saveMissionSchema } from './missionSchema.ts';
import { runsFromSchema, withRun, type ChecklistRun } from './checklistRun.ts';

export async function loadChecklistRuns(mission: ActiveMission): Promise<ChecklistRun[]> {
    const sub = await loadSchemaSubscription(mission);
    const { schema } = await loadMissionSchema(sub);
    return runsFromSchema(schema);
}

/** Add the run, or replace the saved run with the same id. */
export async function saveChecklistRun(mission: ActiveMission, run: ChecklistRun): Promise<void> {
    const sub = await loadSchemaSubscription(mission);
    const loaded = await loadMissionSchema(sub);
    (loaded.schema.incident_response as Record<string, unknown>).checklist_runs = withRun(runsFromSchema(loaded.schema), run);
    await saveMissionSchema(sub, loaded.schema, {
        contentHash: loaded.contentHash,
        legacyLogId: loaded.legacyLogId,
        missionToken: schemaMissionToken(sub, mission),
    });
}

/** Add a log entry to the incident's MGMT DataSync, where the Dashboard reads its logs. */
export async function logChecklistItems(
    mission: ActiveMission,
    entry: { content: string; keywords: string[] },
): Promise<void> {
    const sub = await loadSchemaSubscription(mission);
    await (sub.log as unknown as {
        create(body: { dtg: string; content: string; keywords: string[] }): Promise<unknown>;
    }).create({ dtg: new Date().toISOString(), content: entry.content, keywords: entry.keywords });
}
