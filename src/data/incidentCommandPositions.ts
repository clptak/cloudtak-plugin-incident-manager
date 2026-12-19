import type { RolePositionDef } from './rolePositionTypes.ts';

export const INCIDENT_COMMAND_POSITIONS: RolePositionDef[] = [
    { key: 'ic', title: 'Incident Commander(s)', category: 'incident-command', assigneeMode: 'single' },
    { key: 'dic', title: 'Deputy Incident Commander', category: 'incident-command', assigneeMode: 'single' },
    { key: 'lo', title: 'Liaison Officer', category: 'incident-command', assigneeMode: 'single' },
    { key: 'so', title: 'Safety Officer', category: 'incident-command', assigneeMode: 'single' },
    { key: 'pio', title: 'Public Information Officer', category: 'incident-command', assigneeMode: 'single' },
    { key: 'ops', title: 'Operations Section Chief', category: 'incident-command', assigneeMode: 'single' },
    // Operations, Planning and Logistics elements the IAP's ICS 203/207 name (#83).
    { key: 'branch', title: 'Branch Director', category: 'incident-command', assigneeMode: 'single' },
    { key: 'division', title: 'Division/Group Supervisor', category: 'incident-command', assigneeMode: 'single' },
    { key: 'air-ops', title: 'Air Ops Branch Director', category: 'incident-command', assigneeMode: 'single' },
    { key: 'plan', title: 'Planning Section Chief', category: 'incident-command', assigneeMode: 'single' },
    { key: 'resources-unit', title: 'Resources Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'situation-unit', title: 'Situation Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'documentation-unit', title: 'Documentation Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'demob-unit', title: 'Demobilization Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'log', title: 'Logistics Section Chief', category: 'incident-command', assigneeMode: 'single' },
    { key: 'support-branch', title: 'Support Branch Director', category: 'incident-command', assigneeMode: 'single' },
    { key: 'supply-unit', title: 'Supply Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'facilities-unit', title: 'Facilities Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'ground-support-unit', title: 'Ground Support Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'service-branch', title: 'Service Branch Director', category: 'incident-command', assigneeMode: 'single' },
    { key: 'comms-unit', title: 'Communications Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'medical-unit', title: 'Medical Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'food-unit', title: 'Food Unit Leader', category: 'incident-command', assigneeMode: 'single' },
    { key: 'fin', title: 'Finance Section Chief', category: 'incident-command', assigneeMode: 'single' },
];
