import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    blankHospitalRow,
    copyMedical,
    hasMedicalContent,
    ics206MedicalFields,
    medicalFromValue,
    type IapMedical,
} from './iapMedical.ts';

const TEXT_ONLY: IapMedical = {
    aidStations: 'Base camp first aid',
    transportation: 'Guardian ALS, 911',
    hospitals: 'Flagstaff Medical Center',
    emergencyProcedures: 'Call Medical Unit on Tac 2.',
};

test('an IAP saved before rows existed fills the ICS 206 exactly as before (#65)', () => {
    const saved = medicalFromValue(JSON.parse(JSON.stringify(TEXT_ONLY)));
    assert.deepEqual(saved, TEXT_ONLY);
    assert.deepEqual(ics206MedicalFields(saved), {
        text: {
            NameRow1: 'Base camp first aid',
            'Ambulance ServiceRow1': 'Guardian ALS, 911',
            'Hospital NameRow1': 'Flagstaff Medical Center',
            'Special Medical Emergency Procedures': 'Call Medical Unit on Tac 2.',
        },
        check: [],
    });
});

test('rows fill every cell and checkbox of their table', () => {
    const medical: IapMedical = {
        ...TEXT_ONLY,
        aidStations: '', transportation: '', hospitals: '',
        aidStationRows: [
            { name: 'Aid 1', location: 'Trailhead', contact: 'Med 1', paramedics: 'yes' },
            { name: 'Aid 2', location: 'Drop 4', contact: '', paramedics: 'no' },
        ],
        ambulanceRows: [
            { service: 'Guardian', location: 'Flagstaff', contact: '911', level: 'ALS' },
            { service: 'Rural Metro', location: 'Williams', contact: '', level: 'BLS' },
        ],
        hospitalRows: [{
            name: 'FMC', address: '1200 N Beaver St', contact: '928-555-0100',
            airTime: '10', groundTime: '25', traumaCenter: true, traumaLevel: 'I',
            burnCenter: 'no', helipad: 'yes',
        }],
    };
    const { text, check } = ics206MedicalFields(medical);
    assert.equal(text.NameRow2, 'Aid 2');
    assert.equal(text.LocationRow1, 'Trailhead');
    assert.equal(text['Contact NumbersFrequencyRow1'], 'Med 1');
    assert.equal(text['Ambulance ServiceRow2'], 'Rural Metro');
    assert.equal(text['LocationRow1-2'], 'Flagstaff');
    assert.equal(text['Contact NumbersFrequencyRow1_2'], '911');
    assert.equal(text['Hospital NameRow1'], 'FMC');
    assert.equal(text['Address Latitude  Longitude if HelipadRow1'], '1200 N Beaver St');
    assert.equal(text['Contact Numbers FrequencyRow1'], '928-555-0100');
    assert.equal(text.AirRow1, '10');
    assert.equal(text.GroundRow1, '25');
    assert.equal(text['Trauma Center - Level (Row 1)'], 'I');
    assert.equal(text['Special Medical Emergency Procedures'], 'Call Medical Unit on Tac 2.');
    assert.deepEqual(check, [
        'Paramedics on Site - Yes, Row 1',
        'Paramedics on Site - No, Row 2',
        'Check Box1 Level of Service - ALS',
        'Check Box2 Level of Service - BLS',
        'Check Box Trauma Center 1',
        'Check Box Burn Center No 1',
        'Check Box Helipad Yes 1',
    ]);
});

test('a text box beside rows prints under Special Medical Emergency Procedures', () => {
    const medical: IapMedical = {
        ...TEXT_ONLY,
        hospitalRows: [{ ...blankHospitalRow(), name: 'FMC' }],
    };
    const { text } = ics206MedicalFields(medical);
    assert.equal(text['Hospital NameRow1'], 'FMC');
    // Tables without rows still print their text in the first row.
    assert.equal(text.NameRow1, 'Base camp first aid');
    assert.equal(
        text['Special Medical Emergency Procedures'],
        'Call Medical Unit on Tac 2.\n\nHospitals: Flagstaff Medical Center',
    );
});

test('saved rows are cleaned: wrong types, empty rows and rows past the form are dropped', () => {
    const medical = medicalFromValue({
        aidStations: 5,
        aidStationRows: [
            { name: 'A', paramedics: 'maybe', location: 7 },
            { name: '', location: '  ' },
            'not a row',
            ...Array.from({ length: 8 }, (_, i) => ({ name: `S${i}` })),
        ],
        ambulanceRows: [{ service: 'X', level: 'als' }],
        hospitalRows: [{ name: 'H', traumaCenter: 'yes', helipad: 'no' }],
    });
    assert.equal(medical.aidStations, '');
    assert.equal(medical.aidStationRows?.length, 6);
    assert.deepEqual(medical.aidStationRows?.[0], { name: 'A', location: '', contact: '', paramedics: '' });
    assert.equal(medical.ambulanceRows?.[0].level, '');
    assert.equal(medical.hospitalRows?.[0].traumaCenter, false);
    assert.equal(medical.hospitalRows?.[0].helipad, 'no');
    assert.equal('ambulanceRows' in medicalFromValue({ ambulanceRows: [{ service: ' ' }] }), false);
});

test('the next OP gets its own copy of the rows', () => {
    const medical = medicalFromValue({ hospitalRows: [{ name: 'FMC' }] });
    const next = copyMedical(medical);
    next.hospitalRows![0].name = 'Changed';
    assert.equal(medical.hospitalRows![0].name, 'FMC');
});

test('rows alone count as Medical Plan content', () => {
    assert.equal(hasMedicalContent(medicalFromValue({})), false);
    assert.equal(hasMedicalContent(medicalFromValue({ ambulanceRows: [{ level: 'BLS' }] })), true);
    assert.equal(hasMedicalContent(TEXT_ONLY), true);
});
