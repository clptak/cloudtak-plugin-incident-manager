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

function hasText(row: object): boolean {
    return Object.values(row).some((v) => (typeof v === 'string' ? v.trim() !== '' : v === true));
}

type FieldKind = 'text' | 'yesno' | 'level' | 'flag';

/** How each row field is read; a value of the wrong type is skipped and named. */
const AID_FIELDS: Record<keyof IapAidStationRow, FieldKind> = {
    name: 'text', location: 'text', contact: 'text', paramedics: 'yesno',
};
const AMBULANCE_FIELDS: Record<keyof IapAmbulanceRow, FieldKind> = {
    service: 'text', location: 'text', contact: 'text', level: 'level',
};
const HOSPITAL_FIELDS: Record<keyof IapHospitalRow, FieldKind> = {
    name: 'text', address: 'text', contact: 'text', airTime: 'text', groundTime: 'text',
    traumaCenter: 'flag', traumaLevel: 'text', burnCenter: 'yesno', helipad: 'yesno',
};

function fieldValue(kind: FieldKind, value: unknown): { value: string | boolean; ok: boolean } {
    const empty = kind === 'flag' ? false : '';
    if (value === undefined || value === null) return { value: empty, ok: true };
    if (kind === 'text') return typeof value === 'string' ? { value, ok: true } : { value: empty, ok: false };
    if (kind === 'flag') return typeof value === 'boolean' ? { value, ok: true } : { value: empty, ok: false };
    const allowed = kind === 'yesno' ? ['yes', 'no', ''] : ['ALS', 'BLS', ''];
    return typeof value === 'string' && allowed.includes(value) ? { value, ok: true } : { value: empty, ok: false };
}

/**
 * Rows read safely. A table that is not a list, a row that is not an object,
 * a field of the wrong type and rows past the form's limit are left out, and
 * each is named in `skipped` so a template preview can say so.
 */
function cleanRows<T extends object>(
    value: unknown, label: string, fields: Record<string, FieldKind>, cap: number, skipped: string[],
): T[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
        skipped.push(`${label}: not a list (skipped)`);
        return [];
    }
    const rows: T[] = [];
    value.forEach((raw, index) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            skipped.push(`${label} ${index + 1}: not a row (skipped)`);
            return;
        }
        const rec = raw as Record<string, unknown>;
        const row: Record<string, string | boolean> = {};
        for (const [key, kind] of Object.entries(fields)) {
            const read = fieldValue(kind, rec[key]);
            row[key] = read.value;
            if (!read.ok) skipped.push(`${label} ${index + 1}: "${key}" has the wrong type (skipped)`);
        }
        if (hasText(row)) rows.push(row as T);
    });
    if (rows.length > cap) {
        skipped.push(`${label}: ${rows.length - cap} row${rows.length - cap === 1 ? '' : 's'} past the form's ${cap} (skipped)`);
    }
    return rows.slice(0, cap);
}

export function aidStationRowsFrom(value: unknown, skipped: string[] = []): IapAidStationRow[] {
    return cleanRows<IapAidStationRow>(value, 'Aid station', AID_FIELDS, AID_STATION_ROWS, skipped);
}

export function ambulanceRowsFrom(value: unknown, skipped: string[] = []): IapAmbulanceRow[] {
    return cleanRows<IapAmbulanceRow>(value, 'Ambulance service', AMBULANCE_FIELDS, AMBULANCE_ROWS, skipped);
}

export function hospitalRowsFrom(value: unknown, skipped: string[] = []): IapHospitalRow[] {
    return cleanRows<IapHospitalRow>(value, 'Hospital', HOSPITAL_FIELDS, HOSPITAL_ROWS, skipped);
}

/**
 * A saved Medical Plan read back safely. Empty rows are dropped, and a table
 * with no rows has no row list at all, so an IAP without rows saves exactly
 * as it did before. Anything left out for being the wrong type is named in
 * `skipped`.
 */
export function medicalFromValue(raw: unknown, skipped: string[] = []): IapMedical {
    const med = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    for (const key of MEDICAL_TEXT_KEYS) {
        const v = med[key];
        if (v !== undefined && v !== null && typeof v !== 'string') skipped.push(`${key}: must be text (skipped)`);
    }
    const aid = aidStationRowsFrom(med.aidStationRows, skipped);
    const amb = ambulanceRowsFrom(med.ambulanceRows, skipped);
    const hosp = hospitalRowsFrom(med.hospitalRows, skipped);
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

function plural(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
}

/**
 * Add the template's rows a plan does not have, table by table, up to the
 * form's limit. A row counts as already there when its first column matches
 * (name or service, ignoring case). Nothing in the plan is replaced.
 * Returns the merged Medical Plan and one line per thing added.
 */
export function mergeMedicalRows(plan: IapMedical, template: IapMedical): { medical: IapMedical; changes: string[] } {
    const medical = copyMedical(plan);
    const changes: string[] = [];
    const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

    function addTo<T extends object>(
        have: T[] | undefined, want: T[] | undefined, key: (row: T) => string, cap: number,
        label: [string, string], set: (rows: T[]) => void,
    ): void {
        const rows = [...(have ?? [])];
        const fresh = (want ?? []).filter((w) => !rows.some((h) => key(w) ? same(key(h), key(w)) : false));
        const room = Math.max(0, cap - rows.length);
        const take = fresh.slice(0, room);
        if (take.length) {
            set([...rows, ...take.map((r) => ({ ...r }))]);
            changes.push(`${plural(take.length, label[0], label[1])} (ICS 206)`);
        }
        if (fresh.length > take.length) {
            changes.push(`${plural(fresh.length - take.length, label[0], label[1])} not added: the form holds ${cap} (ICS 206)`);
        }
    }

    addTo(medical.aidStationRows, template.aidStationRows, (r) => r.name, AID_STATION_ROWS,
        ['aid station', 'aid stations'], (rows) => { medical.aidStationRows = rows; });
    addTo(medical.ambulanceRows, template.ambulanceRows, (r) => r.service, AMBULANCE_ROWS,
        ['ambulance service', 'ambulance services'], (rows) => { medical.ambulanceRows = rows; });
    addTo(medical.hospitalRows, template.hospitalRows, (r) => r.name, HOSPITAL_ROWS,
        ['hospital', 'hospitals'], (rows) => { medical.hospitalRows = rows; });
    return { medical, changes };
}
