/**
 * The IAP Medical Plan (ICS 206) data and how it fills the form (#65).
 *
 * The four text boxes are kept. Structured rows are optional: a table with
 * rows fills every cell and checkbox of the official form, and a table
 * without rows prints its text box in the first row, as before, so an IAP
 * saved before rows existed gives the same PDF. Pure: no network or CloudTAK,
 * so tests and bundles behave the same.
 */

export type YesNo = 'yes' | 'no' | '';

/** §3 Medical aid stations. */
export interface IapAidStationRow {
    name: string;
    location: string;
    /** Contact number(s) or frequency. */
    contact: string;
    paramedics: YesNo;
}

/** §4 Transportation (ambulance services). */
export interface IapAmbulanceRow {
    service: string;
    location: string;
    contact: string;
    level: 'ALS' | 'BLS' | '';
}

/** §5 Hospitals. */
export interface IapHospitalRow {
    name: string;
    /** Address, or latitude and longitude when the hospital has a helipad. */
    address: string;
    contact: string;
    airTime: string;
    groundTime: string;
    traumaCenter: boolean;
    traumaLevel: string;
    burnCenter: YesNo;
    helipad: YesNo;
}

/** The text boxes, kept for anything the rows do not hold. */
export interface IapMedicalText {
    aidStations: string;
    transportation: string;
    hospitals: string;
    emergencyProcedures: string;
}

export interface IapMedical extends IapMedicalText {
    /** Absent on IAPs saved before rows existed. */
    aidStationRows?: IapAidStationRow[];
    ambulanceRows?: IapAmbulanceRow[];
    hospitalRows?: IapHospitalRow[];
}

export const MEDICAL_TEXT_KEYS: readonly (keyof IapMedicalText)[] = [
    'aidStations', 'transportation', 'hospitals', 'emergencyProcedures',
];

/** Rows on the official form; the editor offers no more than these. */
export const AID_STATION_ROWS = 6;
export const AMBULANCE_ROWS = 4;
export const HOSPITAL_ROWS = 5;

export function blankAidStationRow(): IapAidStationRow {
    return { name: '', location: '', contact: '', paramedics: '' };
}

export function blankAmbulanceRow(): IapAmbulanceRow {
    return { service: '', location: '', contact: '', level: '' };
}

export function blankHospitalRow(): IapHospitalRow {
    return {
        name: '', address: '', contact: '', airTime: '', groundTime: '',
        traumaCenter: false, traumaLevel: '', burnCenter: '', helipad: '',
    };
}

export function blankMedical(): IapMedical {
    return { aidStations: '', transportation: '', hospitals: '', emergencyProcedures: '' };
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function yesNo(value: unknown): YesNo {
    return value === 'yes' || value === 'no' ? value : '';
}

function records(value: unknown): Record<string, unknown>[] {
    return Array.isArray(value)
        ? value.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
        : [];
}

function hasText(row: object): boolean {
    return Object.values(row).some((v) => (typeof v === 'string' ? v.trim() !== '' : v === true));
}

export function aidStationRowsFrom(value: unknown): IapAidStationRow[] {
    return records(value).map((r) => ({
        name: str(r.name), location: str(r.location), contact: str(r.contact),
        paramedics: yesNo(r.paramedics),
    })).filter(hasText).slice(0, AID_STATION_ROWS);
}

export function ambulanceRowsFrom(value: unknown): IapAmbulanceRow[] {
    return records(value).map((r) => ({
        service: str(r.service), location: str(r.location), contact: str(r.contact),
        level: (r.level === 'ALS' || r.level === 'BLS' ? r.level : '') as IapAmbulanceRow['level'],
    })).filter(hasText).slice(0, AMBULANCE_ROWS);
}

export function hospitalRowsFrom(value: unknown): IapHospitalRow[] {
    return records(value).map((r) => ({
        name: str(r.name), address: str(r.address), contact: str(r.contact),
        airTime: str(r.airTime), groundTime: str(r.groundTime),
        traumaCenter: r.traumaCenter === true, traumaLevel: str(r.traumaLevel),
        burnCenter: yesNo(r.burnCenter), helipad: yesNo(r.helipad),
    })).filter(hasText).slice(0, HOSPITAL_ROWS);
}

/**
 * A saved Medical Plan read back safely. Empty rows are dropped, and a table
 * with no rows has no row list at all, so an IAP without rows saves exactly
 * as it did before.
 */
export function medicalFromValue(raw: unknown): IapMedical {
    const med = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    const aid = aidStationRowsFrom(med.aidStationRows);
    const amb = ambulanceRowsFrom(med.ambulanceRows);
    const hosp = hospitalRowsFrom(med.hospitalRows);
    return {
        aidStations: str(med.aidStations),
        transportation: str(med.transportation),
        hospitals: str(med.hospitals),
        emergencyProcedures: str(med.emergencyProcedures),
        ...(aid.length ? { aidStationRows: aid } : {}),
        ...(amb.length ? { ambulanceRows: amb } : {}),
        ...(hosp.length ? { hospitalRows: hosp } : {}),
    };
}

/** A copy that shares no rows with the original (next OP's carry-forward). */
export function copyMedical(medical: IapMedical): IapMedical {
    return {
        ...medical,
        ...(medical.aidStationRows ? { aidStationRows: medical.aidStationRows.map((r) => ({ ...r })) } : {}),
        ...(medical.ambulanceRows ? { ambulanceRows: medical.ambulanceRows.map((r) => ({ ...r })) } : {}),
        ...(medical.hospitalRows ? { hospitalRows: medical.hospitalRows.map((r) => ({ ...r })) } : {}),
    };
}

function rowsOf<T extends object>(rows: T[] | undefined): T[] {
    return (rows ?? []).filter(hasText);
}

/** True when the Medical Plan has anything to print. */
export function hasMedicalContent(medical: IapMedical): boolean {
    return MEDICAL_TEXT_KEYS.some((k) => medical[k].trim() !== '')
        || rowsOf(medical.aidStationRows).length > 0
        || rowsOf(medical.ambulanceRows).length > 0
        || rowsOf(medical.hospitalRows).length > 0;
}

/**
 * The ICS 206 cells for the Medical Plan: text fields and checkboxes to tick.
 * A table with rows fills them; its text box, if any, then prints under
 * Special Medical Emergency Procedures so nothing is lost. A table without
 * rows prints its text box in the first row, as before rows existed.
 */
export function ics206MedicalFields(medical: IapMedical): { text: Record<string, string>; check: string[] } {
    const text: Record<string, string> = {};
    const check: string[] = [];
    const moved: string[] = [];

    const aid = rowsOf(medical.aidStationRows).slice(0, AID_STATION_ROWS);
    if (aid.length) {
        aid.forEach((r, i) => {
            const n = i + 1;
            text[`NameRow${n}`] = r.name;
            text[`LocationRow${n}`] = r.location;
            text[`Contact NumbersFrequencyRow${n}`] = r.contact;
            if (r.paramedics === 'yes') check.push(`Paramedics on Site - Yes, Row ${n}`);
            if (r.paramedics === 'no') check.push(`Paramedics on Site - No, Row ${n}`);
        });
        if (medical.aidStations.trim()) moved.push(`Medical aid stations: ${medical.aidStations.trim()}`);
    } else {
        text.NameRow1 = medical.aidStations;
    }

    const amb = rowsOf(medical.ambulanceRows).slice(0, AMBULANCE_ROWS);
    if (amb.length) {
        amb.forEach((r, i) => {
            const n = i + 1;
            text[`Ambulance ServiceRow${n}`] = r.service;
            text[`LocationRow${n}-2`] = r.location;
            text[`Contact NumbersFrequencyRow${n}_2`] = r.contact;
            if (r.level) check.push(`Check Box${n} Level of Service - ${r.level}`);
        });
        if (medical.transportation.trim()) moved.push(`Transportation: ${medical.transportation.trim()}`);
    } else {
        text['Ambulance ServiceRow1'] = medical.transportation;
    }

    const hosp = rowsOf(medical.hospitalRows).slice(0, HOSPITAL_ROWS);
    if (hosp.length) {
        hosp.forEach((r, i) => {
            const n = i + 1;
            text[`Hospital NameRow${n}`] = r.name;
            text[`Address Latitude  Longitude if HelipadRow${n}`] = r.address;
            text[`Contact Numbers FrequencyRow${n}`] = r.contact;
            text[`AirRow${n}`] = r.airTime;
            text[`GroundRow${n}`] = r.groundTime;
            text[`Trauma Center - Level (Row ${n})`] = r.traumaLevel;
            if (r.traumaCenter) check.push(`Check Box Trauma Center ${n}`);
            if (r.burnCenter === 'yes') check.push(`Check Box Burn Center Yes ${n}`);
            if (r.burnCenter === 'no') check.push(`Check Box Burn Center No ${n}`);
            if (r.helipad === 'yes') check.push(`Check Box Helipad Yes ${n}`);
            if (r.helipad === 'no') check.push(`Check Box Helipad No ${n}`);
        });
        if (medical.hospitals.trim()) moved.push(`Hospitals: ${medical.hospitals.trim()}`);
    } else {
        text['Hospital NameRow1'] = medical.hospitals;
    }

    text['Special Medical Emergency Procedures'] = moved.length
        ? [medical.emergencyProcedures.trim(), ...moved].filter(Boolean).join('\n\n')
        : medical.emergencyProcedures;
    return { text, check };
}
