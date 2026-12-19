/**
 * One look for FIELD and MGMT DataSync controls in every pane (#77): FIELD
 * (the DataSync field teams see) is azure, MGMT (the sworn-only planning
 * DataSync) is orange, its complement. Change a colour here and every
 * button and badge follows.
 */
export type DataSyncSide = 'field' | 'mgmt';

const COLOR: Record<DataSyncSide, string> = {
    field: 'azure',
    mgmt: 'orange',
};

export const DATASYNC_LABEL: Record<DataSyncSide, string> = {
    field: 'FIELD',
    mgmt: 'MGMT',
};

/** Button colour classes: solid for the main action, outline for the rest. */
export function dataSyncBtn(side: DataSyncSide, outline = false): string {
    return outline ? `btn-outline btn-${COLOR[side]}` : `btn-${COLOR[side]}`;
}

/** Light badge naming a destination ("Sends to MGMT …"). */
export function dataSyncBadge(side: DataSyncSide): string {
    return `bg-${COLOR[side]}-lt`;
}
