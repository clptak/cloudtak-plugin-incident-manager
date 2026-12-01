/** Tabler icons for incident types (#53), by the name stored in settings. */

import type { Component } from 'vue';
import {
    IconAlertTriangle,
    IconBuilding,
    IconCar,
    IconDoor,
    IconDots,
    IconDroplet,
    IconFingerprint,
    IconFlag,
    IconFlame,
    IconLifebuoy,
    IconSearch,
    IconShield,
    IconTarget,
    IconUsers,
} from '@tabler/icons-vue';
import type { IncidentTypeIcon } from './incidentTypes.ts';

export const INCIDENT_TYPE_ICON_COMPONENTS: Record<IncidentTypeIcon, Component> = {
    search: IconSearch,
    lifebuoy: IconLifebuoy,
    flag: IconFlag,
    fingerprint: IconFingerprint,
    flame: IconFlame,
    alert: IconAlertTriangle,
    dots: IconDots,
    shield: IconShield,
    door: IconDoor,
    car: IconCar,
    droplet: IconDroplet,
    building: IconBuilding,
    users: IconUsers,
    target: IconTarget,
};
