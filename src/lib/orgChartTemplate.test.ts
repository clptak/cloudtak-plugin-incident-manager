import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newTeamNode, type HastyTreeNode } from './hastyTeamTree.ts';
import { ics201OrganizationFromTree, orgChartLinesFromTree } from './orgChartExport.ts';
import { icsTemplateTree } from './rolePositions.ts';

function shape(node: HastyTreeNode): unknown {
    return { key: node.self?.roleKey, children: (node.children ?? []).map(shape) };
}

function findByKey(node: HastyTreeNode, key: string): HastyTreeNode | undefined {
    if (node.self?.roleKey === key) return node;
    for (const child of node.children ?? []) {
        const hit = findByKey(child, key);
        if (hit) return hit;
    }
    return undefined;
}

test('the ICS template is IC over Safety, Operations and Planning', () => {
    assert.deepEqual(shape(icsTemplateTree()), {
        key: 'ic',
        children: [
            { key: 'so', children: [] },
            { key: 'ops', children: [] },
            { key: 'plan', children: [] },
        ],
    });
});

test('template boxes are unnamed ICS roles with unique ids', () => {
    const ids: string[] = [];
    const walk = (n: HastyTreeNode): void => {
        assert.equal(n.self?.type, 'role');
        assert.equal(n.self?.roleCategory, 'incident-command');
        assert.equal(n.self?.assigneeName, undefined);
        ids.push(n.self!.id);
        (n.children ?? []).forEach(walk);
    };
    walk(icsTemplateTree());
    assert.equal(new Set(ids).size, 4);
});

test('an unfilled template adds nothing to the ICS 201 or the DataSync log', () => {
    const tree = icsTemplateTree();
    assert.deepEqual(ics201OrganizationFromTree(tree), {
        roles: {},
        sections: { plan: [], ops: [], fin: [], log: [] },
        notes: [],
    });
    assert.deepEqual(orgChartLinesFromTree(tree), []);
});

test('named template boxes fill the ICS 201; teams list under Operations', () => {
    const tree = icsTemplateTree();
    findByKey(tree, 'ic')!.self!.assigneeName = 'Pat Commander';
    findByKey(tree, 'ops')!.self!.assigneeName = 'Ollie Ops';
    findByKey(tree, 'ops')!.children!.push(newTeamNode('Team 1', 'Hasty'));
    const org = ics201OrganizationFromTree(tree);
    assert.equal(org.roles.incidentCommanders, 'Pat Commander');
    assert.equal(org.roles.operationsSectionChief, 'Ollie Ops');
    assert.equal(org.roles.safetyOfficer, undefined);
    assert.deepEqual(org.sections.ops, ['Team 1']);
    assert.deepEqual(org.notes, []);
});
