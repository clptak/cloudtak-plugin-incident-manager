<template>
    <div>
        <TablerInlineAlert
            v-if='!activeMission'
            severity='warning'
            title='Mission Required'
            description='Select or create an incident in Open Incident first.'
        />
        <TablerInlineAlert
            v-else-if='!activeMission.mgmt'
            severity='warning'
            title='Management Sync Required'
            description='This incident predates the dual-sync model (no management DataSync), so operational periods cannot be managed here. Create a new incident with Management Channels set.'
        />

        <template v-else>
            <TablerInlineAlert
                v-if='error'
                class='mb-3'
                severity='danger'
                title='Error'
                :description='error'
            />
            <TablerInlineAlert
                v-if='notice'
                class='mb-3'
                severity='success'
                title='Done'
                :description='notice'
            />

            <!-- ── Operational Periods ─────────────────────────────────── -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Operational Periods
                    </p>
                </template>

                <div
                    v-if='loadingRegistry'
                    class='text-muted small'
                >
                    Loading registry…
                </div>
                <template v-else>
                    <div
                        v-if='!registry.length'
                        class='text-muted small mb-2'
                    >
                        No operational periods yet. Opening OP1 begins the Area Search phase.
                    </div>
                    <div
                        v-for='op in registry'
                        :key='op.guid'
                        class='cloudtak-accent border rounded-3 mb-2 px-3 py-2'
                    >
                        <div class='d-flex flex-wrap align-items-center gap-2'>
                            <strong>OP{{ op.opNumber }}</strong>
                            <span class='text-muted small'>{{ op.name }}</span>
                            <span
                                class='badge ms-1'
                                :class='statusBadgeClass(op.status)'
                                :title='op.status === "planning" ? "Management channels only - field users cannot see this OP yet" : ""'
                            >{{ op.status }}</span>
                            <span
                                v-if='currentOp && op.guid === currentOp.guid'
                                class='badge bg-blue-lt text-blue'
                                title='Assignments, roster and IPP below apply to this OP'
                            >working</span>
                            <span class='text-muted small ms-auto'>
                                {{ op.openedAt ? shortDt(op.openedAt) : '' }}
                                {{ op.activatedAt ? `· started ${shortDt(op.activatedAt)}` : '' }}
                                {{ op.closedAt ? `→ ${shortDt(op.closedAt)}` : '' }}
                            </span>
                            <button
                                v-if='op.status !== "closed" && !(currentOp && op.guid === currentOp.guid)'
                                class='btn btn-link btn-sm p-0'
                                :disabled='busy'
                                title='Make this the OP that assignments, roster and IPP below apply to'
                                @click='workingOpGuid = op.guid'
                            >
                                Work on
                            </button>
                            <button
                                class='btn btn-link btn-sm p-0'
                                :disabled='busy'
                                title='Generate the Incident Action Plan PDF for this operational period'
                                @click='onGenerateIap(op)'
                            >
                                IAP
                            </button>
                            <button
                                v-if='op.status !== "closed"'
                                class='btn btn-link btn-sm p-0'
                                :disabled='busy'
                                @click='makeMapActive(op.guid, op.name)'
                            >
                                Set active
                            </button>
                            <button
                                v-if='op.status === "planning"'
                                class='btn btn-link btn-sm p-0 text-success'
                                :disabled='busy'
                                @click='confirmOp = { kind: "activate", guid: op.guid }'
                            >
                                Start
                            </button>
                            <button
                                v-if='op.status !== "closed"'
                                class='btn btn-link btn-sm p-0 text-danger'
                                :disabled='busy'
                                @click='confirmOp = { kind: "close", guid: op.guid }'
                            >
                                Close
                            </button>
                        </div>

                        <!-- Inline confirmations (no browser dialogs) -->
                        <div
                            v-if='confirmOp && confirmOp.guid === op.guid'
                            class='small d-flex flex-wrap align-items-center gap-2 mt-2'
                        >
                            <template v-if='confirmOp.kind === "activate"'>
                                <span class='text-success'>
                                    Start OP{{ op.opNumber }}? Field channels become
                                    <strong>{{ (op.plannedChannels || op.channels).join(', ') }}</strong>.
                                    <span v-if='activeOps.length'>
                                        OP{{ activeOps.map((o) => o.opNumber).join(', OP') }} stays open until someone closes it.
                                    </span>
                                </span>
                                <button
                                    class='btn btn-success btn-sm py-0'
                                    :disabled='busy'
                                    @click='onActivateOp(op)'
                                >
                                    {{ busy ? 'Working…' : `Start OP${op.opNumber}` }}
                                </button>
                            </template>
                            <template v-else>
                                <span class='text-danger'>
                                    <template v-if='op.status === "planning"'>
                                        Close OP{{ op.opNumber }} without opening it to the field?
                                    </template>
                                    <template v-else>
                                        Close OP{{ op.opNumber }}? Field channels are removed —
                                        volunteers lose access and visibility (fades as server caches expire).
                                    </template>
                                </span>
                                <button
                                    class='btn btn-danger btn-sm py-0'
                                    :disabled='busy'
                                    @click='onCloseOp(op)'
                                >
                                    {{ busy ? 'Working…' : `Close OP${op.opNumber}` }}
                                </button>
                            </template>
                            <button
                                class='btn btn-link btn-sm p-0'
                                :disabled='busy'
                                @click='confirmOp = null'
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                    <div class='form-text mb-1'>
                        Active mission = where new markers, clues, and logs land.
                        <button
                            class='btn btn-link btn-sm p-0 align-baseline'
                            :disabled='busy'
                            @click='makeMapActive(activeMission.guid, activeMission.name)'
                        >
                            Set common map active
                        </button>
                    </div>

                    <div
                        v-if='!planningOp'
                        class='mt-3'
                    >
                        <label class='form-label'>Channels for OP{{ nextOp }}</label>
                        <GroupSelect
                            v-model='opChannels'
                            :active='true'
                            direction='IN'
                        />
                        <div class='form-text'>
                            Field + management channels (defaults from the incident common map).
                            Subscribed volunteers can add markers and logs immediately.
                        </div>
                        <TablerEnum
                            v-if='!isSearchIncident'
                            v-model='opTemplateLabel'
                            class='mt-3'
                            label='Template'
                            :options='opTemplateOptions'
                            :disabled='templatesLoading'
                        />
                        <div
                            v-else
                            class='form-text mt-2'
                        >
                            <template v-if='templatesLoading'>
                                Loading the search OP template…
                            </template>
                            <template v-else-if='searchOpTemplateName'>
                                New OP DataSync uses the
                                <strong>{{ searchOpTemplateName }}</strong>
                                template from Settings.
                            </template>
                            <template v-else>
                                No SAR template found — OP will be created without a template.
                                Set one in Settings.
                            </template>
                        </div>
                        <div class='d-flex flex-wrap gap-2 mt-2'>
                            <button
                                class='btn btn-primary'
                                :disabled='busy || !opChannels.length'
                                @click='onPlanOp'
                            >
                                {{ busy ? 'Working…' : `Plan OP${nextOp}` }}
                            </button>
                        </div>
                        <div class='form-text'>
                            <strong>Plan</strong> creates OP{{ nextOp }} on the management channels only, so the
                            IAP, resources and assignments can be prepared before the field sees it;
                            <strong>Start</strong> it when the period begins.
                        </div>
                    </div>
                    <div
                        v-if='currentOp'
                        class='mt-3'
                    >
                        <button
                            class='btn btn-outline-primary me-2'
                            :disabled='busy'
                            @click='onPublishIpp'
                        >
                            Publish IPP to OP{{ currentOp.opNumber }}
                        </button>
                        <button
                            class='btn btn-outline-primary me-2'
                            :disabled='busy'
                            @click='openClueForm'
                        >
                            Add Influence of Clue
                        </button>
                    </div>
                </template>
            </TablerBorder>

            <!-- ── IAP builder (editable, prefilled) ───────────────────── -->
            <TablerBorder
                v-if='iapOp'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Incident Action Plan
                    </p>
                </template>
                <IapBuilder
                    :key='iapOp.guid'
                    :op='iapOp'
                    :registry='registry'
                    :category='iapCategory'
                    @close='closeIap'
                />
            </TablerBorder>

            <!-- ── Influence of Clue (ISM 8.17/8.18) — inline, map stays usable ── -->
            <TablerBorder
                v-if='clueFormOpen && currentOp'
                id='im-clue-form'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Add Influence of Clue — OP{{ clueForm.opNumber }}
                    </p>
                </template>

                <p class='form-text mt-0 mb-2'>
                    Rate what the clue suggests — assuming it is authentic — for R.O.W. and
                    every segment: A = strongly suggests subject IS here, E = says nothing,
                    I = strongly suggests subject is NOT here. Authenticity then discounts
                    the whole update.
                </p>

                <div class='row g-2'>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='clueForm.description'
                            label='Description'
                            placeholder='e.g. Wallet found in Segment 1'
                        />
                        <div
                            v-if='cluePointOptions.length'
                            class='mt-1'
                        >
                            <select
                                class='form-select form-select-sm'
                                @change='onCluePointPick($event)'
                            >
                                <option value=''>
                                    — or pick a clue marker from {{ currentOp.name }} —
                                </option>
                                <option
                                    v-for='m in cluePointOptions'
                                    :key='m.uid'
                                    :value='m.callsign'
                                >
                                    {{ m.callsign }}
                                </option>
                            </select>
                        </div>
                    </div>
                    <div class='col-md-3'>
                        <label class='form-label'>Authenticity</label>
                        <select
                            v-model.number='clueForm.authIndex'
                            class='form-select form-select-sm'
                        >
                            <option
                                v-for='(opt, i) in CLUE_AUTHENTICITY_OPTIONS'
                                :key='opt.label'
                                :value='i'
                            >
                                {{ opt.label }}
                            </option>
                        </select>
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='clueForm.xref'
                            label='X Reference to paperwork'
                        />
                    </div>
                </div>

                <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                    Relative importance of clue
                </p>
                <div class='row g-3'>
                    <div class='col-lg-7'>
                        <div class='table-responsive'>
                            <table class='table table-sm mb-0 align-middle w-auto'>
                                <tbody>
                                    <tr
                                        v-for='row in clueLetterRows'
                                        :key='row.key'
                                    >
                                        <td class='small text-muted pe-3 text-nowrap'>
                                            {{ row.label }}
                                        </td>
                                        <td>
                                            <div
                                                class='btn-group btn-group-sm'
                                                role='group'
                                            >
                                                <button
                                                    v-for='l in CLUE_LETTERS'
                                                    :key='l'
                                                    type='button'
                                                    class='btn px-2'
                                                    :class='letterScaleClass(l, clueForm.letters[row.key] === l, "secondary")'
                                                    :title='clueLetterHint(l)'
                                                    @click='clueForm.letters[row.key] = l'
                                                >
                                                    {{ l }}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div class='col-lg-5'>
                        <div class='cloudtak-accent border rounded-3 p-2 h-100'>
                            <p class='text-uppercase text-white-50 small mb-1'>
                                Significance of Clue (ISM Table 8.17)
                            </p>
                            <div
                                v-for='l in CLUE_LETTERS'
                                :key='l'
                                class='small d-flex gap-2'
                            >
                                <strong
                                    :class='letterScaleLegendClass(l)'
                                    style='min-width: 1rem;'
                                >{{ l }}</strong>
                                <span :class='CLUE_SCALE[l] ? "" : "text-muted"'>
                                    {{ CLUE_SCALE[l] || '—' }}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class='d-flex gap-2 mt-3'>
                    <button
                        class='btn btn-primary btn-sm'
                        :disabled='busy || !clueForm.description.trim()'
                        @click='onAcceptClue'
                    >
                        {{ busy ? 'Working…' : 'Accept' }}
                    </button>
                    <button
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='busy'
                        @click='clueFormOpen = false'
                    >
                        Cancel
                    </button>
                </div>
            </TablerBorder>

            <!-- ── Assignments ─────────────────────────────────────────── -->
            <TablerBorder
                v-if='currentOp'
                id='im-op-assign'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Assignments — OP{{ currentOp.opNumber }}
                    </p>
                </template>

                <p class='text-muted small mb-2 d-flex align-items-center gap-2'>
                    <span>
                        Publishing copies each {{ isSearchIncident ? 'segment polygon' : 'feature' }}
                        into {{ currentOp.name }} so field personnel receive it on their
                        channel, and adds it to the Assignment Status List (the basis
                        for this OP's IAP).
                        Work with no map object, such as interviews, needs only its details:
                        it gets a 204 with no map{{ isSearchIncident ? ' and stays out of the POA/POD math' : '' }}.
                    </span>
                    <button
                        v-if='!isSearchIncident || assignRows.some((r) => r.kind !== "search")'
                        class='btn btn-link btn-sm p-0 ms-auto text-nowrap'
                        :disabled='loadingTargets'
                        @click='loadFeatureTargets(true)'
                    >
                        {{ loadingTargets ? 'Loading…' : 'Refresh features' }}
                    </button>
                </p>

                <div
                    v-if='!targets.length'
                    class='text-muted small mb-2'
                >
                    <template v-if='isSearchIncident && undrawnSegmentCount'>
                        No drawn segments yet. {{ UNDRAWN_EXPLAINER }}
                    </template>
                    <template v-else-if='isSearchIncident'>
                        No segments registered. Draw and register segments in
                        Search Transition → Segmentation to task search assignments.
                    </template>
                    <template v-else>
                        Nothing on the map to task yet. Draw or drop what this period is
                        working — a structure marker, a division polygon, a road line —
                        then hit Refresh features.
                    </template>
                </div>
                <div
                    v-if='isSearchIncident && targets.length && undrawnSegmentCount'
                    class='form-text mt-0 mb-2'
                >
                    {{ undrawnSegmentCount }} declared segment{{ undrawnSegmentCount === 1 ? ' is' : 's are' }}
                    not drawn yet and can't be assigned. {{ UNDRAWN_EXPLAINER }}
                </div>
                <div>
                    <div class='row g-2 small text-white-50 d-none d-md-flex'>
                        <div
                            v-if='isSearchIncident'
                            class='col-md-2'
                        >
                            Type
                        </div>
                        <div :class='isSearchIncident ? "col-md-3" : "col-md-4"'>
                            {{ targetNoun }}
                        </div>
                        <div class='col-md-3'>
                            Team / Resource
                        </div>
                        <div :class='isSearchIncident ? "col-md-3" : "col-md-4"'>
                            Details
                        </div>
                    </div>
                    <div
                        v-for='(row, i) in assignRows'
                        :key='row.key'
                        class='row g-2 align-items-center mb-1'
                    >
                        <div
                            v-if='isSearchIncident'
                            class='col-md-2'
                        >
                            <select
                                :value='row.kind'
                                class='form-select form-select-sm'
                                :aria-label='`Type of assignment ${i + 1}`'
                                title='Only search assignments work a segment and count in the POA/POD math'
                                @change='setRowKind(row, ($event.target as HTMLSelectElement).value)'
                            >
                                <option
                                    v-for='k in ASSIGNMENT_KINDS'
                                    :key='k.value'
                                    :value='k.value'
                                >
                                    {{ k.label }}
                                </option>
                            </select>
                        </div>
                        <div :class='isSearchIncident ? "col-md-3" : "col-md-4"'>
                            <select
                                v-model='row.segmentUid'
                                class='form-select form-select-sm'
                                :aria-label='`${rowTargetNoun(row)} for assignment ${i + 1}`'
                            >
                                <option value=''>
                                    — {{ rowTargetNoun(row).toLowerCase() }} —
                                </option>
                                <option
                                    v-if='row.kind !== "search"'
                                    :value='NO_MAP'
                                >
                                    No map object
                                </option>
                                <option
                                    v-for='t in rowTargets(row)'
                                    :key='t.uid'
                                    :value='t.uid'
                                >
                                    {{ t.label }}{{ t.detail ? ` · ${t.detail}` : '' }}{{ assignedThisOp.has(t.uid) ? ` — published OP${currentOp.opNumber}` : '' }}
                                </option>
                            </select>
                        </div>
                        <div class='col-md-3'>
                            <select
                                v-if='opResourceOptions.length'
                                v-model='row.team'
                                class='form-select form-select-sm'
                                :aria-label='`Team or resource for assignment ${i + 1}`'
                            >
                                <option value=''>
                                    — unassigned —
                                </option>
                                <option
                                    v-for='r in opResourceOptions'
                                    :key='r'
                                    :value='r'
                                >
                                    {{ r }}
                                </option>
                                <option
                                    v-if='row.team && !opResourceOptions.includes(row.team)'
                                    :value='row.team'
                                >
                                    {{ row.team }}
                                </option>
                            </select>
                            <input
                                v-else
                                v-model='row.team'
                                class='form-control form-control-sm'
                                placeholder='Team / resource'
                                :aria-label='`Team or resource for assignment ${i + 1}`'
                            >
                        </div>
                        <div :class='isSearchIncident ? "col-md-3" : "col-md-4"'>
                            <input
                                v-model='row.details'
                                class='form-control form-control-sm'
                                :placeholder='row.segmentUid === NO_MAP ? "Describe the work (required)" : "Details (optional)"'
                                :aria-label='`Details for assignment ${i + 1}`'
                            >
                        </div>
                        <div class='col-md-1 d-flex gap-2 justify-content-end'>
                            <button
                                class='btn btn-link btn-sm p-0'
                                title='Center the map on this'
                                :disabled='!row.segmentUid || row.segmentUid === NO_MAP'
                                @click='flyToCandidate(row.segmentUid)'
                            >
                                locate
                            </button>
                            <button
                                class='btn btn-link btn-sm p-0 text-danger'
                                title='Remove this row'
                                :aria-label='`Remove assignment ${i + 1}`'
                                @click='removeAssignRow(row.key)'
                            >
                                ×
                            </button>
                        </div>
                        <div
                            v-if='duplicateRow(row)'
                            class='col-12 form-text text-danger mt-0'
                        >
                            Another row already assigns this resource to this {{ targetNoun.toLowerCase() }}.
                        </div>
                        <div
                            v-else-if='publishedSameResource(row)'
                            class='col-12 form-text text-warning mt-0'
                        >
                            {{ row.team.trim() || 'Unassigned' }} is already published to OP{{ currentOp.opNumber }} here — publishing again replaces its details.
                        </div>
                        <div
                            v-else-if='otherResourcesOn(row).length'
                            class='col-12 form-text mt-0'
                        >
                            Also assigned here in OP{{ currentOp.opNumber }}: {{ otherResourcesOn(row).join(', ') }}
                        </div>
                    </div>
                    <div
                        v-if='!opResourceOptions.length'
                        class='form-text'
                    >
                        No resources are on OP{{ currentOp.opNumber }} yet. Add one to pick it from a list here.
                    </div>
                    <div class='d-flex flex-wrap gap-2 mt-2'>
                        <button
                            class='btn btn-outline-primary btn-sm'
                            @click='addAssignRow'
                        >
                            + Add assignment
                        </button>
                        <button
                            type='button'
                            class='btn btn-outline-secondary btn-sm'
                            @click='goToResources'
                        >
                            Add resource for OP{{ currentOp.opNumber }}…
                        </button>
                        <button
                            class='btn btn-primary btn-sm'
                            :disabled='busy || !readyAssignRows.length || assignRows.some(duplicateRow)'
                            @click='onPublishAssignments'
                        >
                            {{ busy ? 'Working…' : `Publish ${readyAssignRows.length || ''} to OP${currentOp.opNumber}` }}
                        </button>
                    </div>
                </div>
            </TablerBorder>

            <!-- ── Assignment Status List (#23) ───────────────────────── -->
            <TablerBorder
                v-if='statusRows.length'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Assignment Status List ({{ statusRows.length }})
                    </p>
                </template>

                <div
                    v-for='row in statusRows'
                    :key='row.key'
                    class='border-bottom py-1'
                >
                    <div class='small d-flex flex-wrap align-items-center gap-2'>
                        <span>
                            OP{{ row.opNumber }} · {{ row.label }}
                            <span
                                v-if='row.assignment && row.assignment.kind && row.assignment.kind !== "search"'
                                class='badge bg-secondary-lt ms-1'
                            >{{ assignmentKindLabel(row.assignment.kind) }}</span>
                            <span
                                v-if='row.assignment && !hasMapObject(row.assignment)'
                                class='text-muted fst-italic'
                            > · no map object</span>
                            <span
                                v-if='row.team'
                                class='text-muted'
                            > · {{ row.team }}</span>
                            <span
                                v-if='row.assignment?.notes'
                                class='text-muted'
                            > · {{ row.assignment.notes }}</span>
                            <span
                                v-if='!row.assignment'
                                class='text-muted fst-italic'
                            > · not on an assignment</span>
                        </span>
                        <button
                            v-if='!row.debriefs.length && canDebrief(row)'
                            type='button'
                            class='btn btn-link btn-sm p-0 text-danger ms-auto'
                            :disabled='busy'
                            :title='`Fill in the completed-assignment form for ${row.team || "this assignment"} on ${row.label}`'
                            @click='startAssignmentDebrief(row.assignment!)'
                        >
                            Debrief
                        </button>
                        <div
                            v-if='row.debriefs.length'
                            class='ms-auto d-flex flex-column align-items-end gap-1'
                        >
                            <div
                                v-for='(d, di) in row.debriefs'
                                :key='debriefKeyOf(d)'
                                class='d-flex flex-wrap align-items-center justify-content-end gap-2'
                            >
                                <button
                                    type='button'
                                    class='badge bg-success-lt text-success border-0'
                                    :disabled='busy'
                                    :title='`Recorded ${shortDt(d.recordedAt || "")}. Click to correct this debrief.`'
                                    @click='startEdit(d)'
                                >
                                    {{ debriefBadge(d) }}
                                </button>
                                <span
                                    v-if='d.correctedAt'
                                    class='text-warning'
                                    :title='`Corrected ${shortDt(d.correctedAt)}`'
                                >corrected</span>
                                <button
                                    v-if='di === row.debriefs.length - 1 && canDebrief(row)'
                                    type='button'
                                    class='btn btn-link btn-sm p-0 text-danger'
                                    :disabled='busy'
                                    :title='`Record another sortie for ${row.team || "this assignment"} on ${row.label}`'
                                    @click='startAssignmentDebrief(row.assignment!)'
                                >
                                    Debrief again
                                </button>
                                <button
                                    class='btn btn-link btn-sm p-0 d-flex align-items-center gap-1'
                                    :disabled='trackBusy'
                                    title='Attach a GPS track log to this debrief'
                                    @click='toggleTrackPanel(d)'
                                >
                                    <IconRoute
                                        :size='16'
                                        :stroke-width='2'
                                    />
                                    <span class='d-none d-md-inline'>Attach GPS Track Log</span>
                                </button>
                                <button
                                    v-if='isSearchIncident'
                                    type='button'
                                    class='btn btn-ghost-secondary btn-sm p-1'
                                    :disabled='pdfBusy'
                                    title='ICS 204A PDF for this debrief'
                                    aria-label='ICS 204A PDF for this debrief'
                                    @click='togglePdfPanel(d)'
                                >
                                    <IconFileTypePdf
                                        :size='16'
                                        :stroke-width='1.5'
                                    />
                                </button>
                                <button
                                    type='button'
                                    class='btn btn-ghost-secondary btn-sm p-1'
                                    :disabled='busy'
                                    title='Delete this debrief'
                                    aria-label='Delete this debrief'
                                    @click='deletingKey = debriefKeyOf(d)'
                                >
                                    <IconTrash
                                        :size='16'
                                        :stroke-width='1.5'
                                    />
                                </button>
                            </div>
                        </div>
                    </div>

                    <template
                        v-for='d in row.debriefs'
                        :key='debriefKeyOf(d)'
                    >
                        <div
                            v-if='pdfPanelKey === debriefKeyOf(d)'
                            class='cloudtak-accent border rounded-3 my-2 p-2 small'
                        >
                            <div class='d-flex flex-wrap align-items-center gap-2'>
                                <IconFileTypePdf
                                    :size='18'
                                    :stroke-width='1.5'
                                />
                                <span class='fw-bold'>ICS 204A</span>
                                <span class='text-white-50'>{{ ics204aFilenameFor(d) }}</span>
                                <button
                                    type='button'
                                    class='btn btn-sm btn-outline-primary ms-auto'
                                    :disabled='pdfBusy'
                                    @click='downloadIcs204a(d)'
                                >
                                    Download PDF
                                </button>
                                <button
                                    type='button'
                                    class='btn btn-sm'
                                    :class='dataSyncBtn("mgmt", true)'
                                    :disabled='pdfBusy || !activeMission?.mgmt'
                                    :title='activeMission?.mgmt ? "" : "Needs a MGMT DataSync"'
                                    @click='uploadIcs204a(d)'
                                >
                                    {{ pdfBusy ? 'Working…' : 'Add PDF to MGMT DataSync' }}
                                </button>
                                <button
                                    type='button'
                                    class='btn btn-link btn-sm p-0'
                                    :disabled='pdfBusy'
                                    @click='pdfPanelKey = null'
                                >
                                    Close
                                </button>
                            </div>
                            <div
                                v-if='!d.ics204a'
                                class='form-text mt-1 mb-0'
                            >
                                This debrief has no ICS 204A details yet, so only the header and POD are filled
                                in. Click its badge to add them.
                            </div>
                        </div>

                        <div
                            v-if='deletingKey === debriefKeyOf(d)'
                            class='cloudtak-accent border border-warning rounded-3 my-2 p-2 small'
                            role='alertdialog'
                        >
                            <div class='d-flex align-items-start gap-2'>
                                <IconAlertTriangle
                                    class='text-warning flex-shrink-0'
                                    :size='20'
                                    :stroke-width='1.5'
                                />
                                <div>
                                    <div class='fw-bold text-warning'>
                                        Delete this debrief?
                                    </div>
                                    <div>
                                        OP{{ d.opNumber }} · {{ d.label || segmentLabel(d.segmentUid) }}<span
                                            v-if='d.resource'
                                        > · {{ d.resource }}</span> · {{ debriefBadge(d) }}.
                                        <span v-if='d.pod !== undefined'>Its POD comes out of the CASIE rollup and the POAs change.</span>
                                        This cannot be undone.<span
                                            v-if='d.tracks?.length'
                                        > Its track lines stay in the OP sync.</span>
                                    </div>
                                    <div class='d-flex gap-2 mt-2'>
                                        <button
                                            class='btn btn-danger btn-sm'
                                            :disabled='busy'
                                            @click='onDeleteDebrief(d)'
                                        >
                                            {{ busy ? 'Deleting…' : 'Delete debrief' }}
                                        </button>
                                        <button
                                            class='btn btn-outline-secondary btn-sm'
                                            :disabled='busy'
                                            @click='deletingKey = null'
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Attached tracks -->
                        <div
                            v-for='t in (d.tracks || [])'
                            :key='t.uid'
                            class='small text-muted d-flex align-items-center gap-2 ps-3'
                        >
                            <IconRoute
                                :size='14'
                                :stroke-width='2'
                            />
                            <span>
                                {{ t.name }} · {{ t.lengthMi }} mi · {{ t.points }} pts<span
                                    v-if='t.sourcePoints'
                                > of {{ t.sourcePoints }}</span>
                                <span v-if='t.startedAt'> · {{ shortDt(t.startedAt) }}</span>
                            </span>
                            <button
                                class='btn btn-link btn-sm p-0 ms-auto'
                                title='Center the map on this track'
                                @click='flyToCandidate(t.uid)'
                            >
                                locate
                            </button>
                            <button
                                class='btn btn-link btn-sm p-0 text-danger'
                                :disabled='trackBusy'
                                title='Remove the reference — the line stays in the OP sync'
                                @click='onDetachTrack(d, t.uid)'
                            >
                                detach
                            </button>
                        </div>

                        <!-- ── Attach panel — inline, map stays usable ──────── -->
                        <div
                            v-if='trackPanel && trackPanel.key === debriefKeyOf(d)'
                            class='cloudtak-accent border border-info rounded-3 mt-2 mb-2 p-3'
                        >
                            <p class='text-uppercase text-info small mb-1'>
                                Attach GPS Track Log — {{ trackPanel.label }}
                            </p>
                            <p
                                v-if='!trackPanel.op'
                                class='form-text mt-0 mb-0 text-warning'
                            >
                                OP{{ d.opNumber }} is not in the registry, so there is no
                                DataSync to file a track into.
                            </p>
                            <template v-else>
                                <p class='form-text mt-0 mb-2'>
                                    Filed under the <strong>Track Logs</strong> folder in
                                    {{ trackPanel.op.name }}. GPX/KML uploads are converted
                                    to GeoJSON and stored as a mission file on that DataSync.
                                </p>

                                <div class='row g-3'>
                                    <div class='col-md-6'>
                                        <label class='form-label'>Upload a file</label>
                                        <input
                                            type='file'
                                            class='form-control form-control-sm'
                                            :accept='TRACK_FILE_ACCEPT'
                                            :disabled='trackBusy'
                                            @change='onTrackFile'
                                        >
                                        <div class='form-text'>
                                            GPX and KML are converted to GeoJSON and imported
                                            into this OP DataSync — CloudTAK cannot overlay GPX.
                                            Multi-track files attach every track. Long tracks
                                            are thinned on the map; the GeoJSON file keeps every
                                            fix.
                                        </div>

                                        <!-- Single-track file: name it before filing.
                                                 Handheld exports carry generic track names, and
                                                 one assignment often has several units out. -->
                                        <div
                                            v-if='pendingTrack'
                                            class='mt-2'
                                        >
                                            <TablerInput
                                                v-model='pendingTrack.callsign'
                                                label='Track name'
                                                :disabled='trackBusy'
                                                @keyup.enter='onConfirmPendingTrack'
                                            />
                                            <div class='form-text'>
                                                {{ pendingTrack.source }} ·
                                                {{ pendingTrack.lengthMi }} mi ·
                                                {{ pendingTrack.track.coords.length }} fixes<span
                                                    v-if='pendingTrack.sourceName'
                                                > · named "{{ pendingTrack.sourceName }}" in the file</span>
                                            </div>
                                            <div class='d-flex gap-2 mt-2'>
                                                <button
                                                    class='btn btn-primary btn-sm'
                                                    :disabled='trackBusy || !pendingTrack.callsign.trim()'
                                                    @click='onConfirmPendingTrack'
                                                >
                                                    {{ trackBusy ? 'Attaching…' : 'Attach track' }}
                                                </button>
                                                <button
                                                    class='btn btn-link btn-sm'
                                                    :disabled='trackBusy'
                                                    @click='pendingTrack = null'
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div class='col-md-6'>
                                        <label class='form-label d-flex align-items-center'>
                                            Or pick a line from the map
                                            <button
                                                class='btn btn-link btn-sm p-0 ms-auto'
                                                :disabled='loadingTracks'
                                                @click='loadTrackCandidates'
                                            >
                                                {{ loadingTracks ? 'Loading…' : 'Refresh' }}
                                            </button>
                                        </label>
                                        <div
                                            v-if='loadingTracks'
                                            class='text-muted small'
                                        >
                                            Looking for lines…
                                        </div>
                                        <div
                                            v-else-if='!trackCandidates.length'
                                            class='text-muted small'
                                        >
                                            No unfiled lines found. Draw the track on the map,
                                            then hit Refresh.
                                        </div>
                                        <div
                                            v-for='c in trackCandidates'
                                            :key='c.uid'
                                            class='d-flex align-items-center gap-2 mb-1'
                                        >
                                            <button
                                                class='btn btn-outline-primary btn-sm py-0'
                                                :disabled='trackBusy'
                                                @click='onAttachCandidate(c)'
                                            >
                                                Attach
                                            </button>
                                            <span class='small'>
                                                {{ c.callsign }}
                                                <span class='text-muted'>· {{ c.lengthMi }} mi · {{ c.source }}</span>
                                            </span>
                                            <button
                                                class='btn btn-link btn-sm p-0 ms-auto'
                                                title='Center map on this line'
                                                @click.prevent='flyToCandidate(c.uid)'
                                            >
                                                locate
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </template>

                            <div class='d-flex align-items-center gap-2 mt-2'>
                                <span
                                    v-if='trackBusy'
                                    class='text-muted small'
                                >Publishing to the OP sync…</span>
                                <button
                                    class='btn btn-link btn-sm ms-auto'
                                    :disabled='trackBusy'
                                    @click='trackPanel = null'
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </template>
                </div>
            </TablerBorder>

            <!-- ── Check-In ────────────────────────────────────────────── -->
            <TablerBorder
                v-if='currentOp'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0 d-flex align-items-center w-100'>
                        <span>Roster — OP{{ currentOp.opNumber }} Subscribers</span>
                        <button
                            class='btn btn-outline-primary btn-sm ms-auto'
                            :disabled='loadingSubscribers'
                            @click='refreshSubscribers'
                        >
                            {{ loadingSubscribers ? 'Loading…' : 'Refresh' }}
                        </button>
                    </p>
                </template>

                <div
                    v-if='!subscribers.length'
                    class='text-muted small'
                >
                    No subscribers yet. Volunteers appear here after subscribing to
                    {{ currentOp.name }}.
                </div>
                <div
                    v-for='sub in subscribers'
                    :key='sub.clientUid'
                    class='d-flex align-items-center gap-2 border-bottom py-1'
                >
                    <span>{{ sub.username }}</span>
                    <span class='badge bg-secondary-lt text-secondary'>{{ roleLabel(sub.role) }}</span>
                    <button
                        v-if='sub.role === "MISSION_READONLY_SUBSCRIBER"'
                        class='btn btn-outline-success btn-sm ms-auto'
                        :disabled='busy'
                        @click='onCheckIn(sub)'
                    >
                        Check In
                    </button>
                </div>
            </TablerBorder>

            <!-- ── Debrief / POD ───────────────────────────────────────── -->
            <TablerBorder
                v-if='registry.length'
                id='im-debrief-form'
                class='cloudtak-accent text-white mb-3'
                :class='debriefHighlight ? "border border-primary" : ""'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        {{ isSearchIncident ? 'Add Completed Search Assignment' : 'Add Completed Assignment' }}
                    </p>
                </template>

                <div class='row g-2'>
                    <div class='col-md-6'>
                        <label class='form-label d-flex align-items-center'>
                            {{ targetNoun }}
                            <button
                                v-if='!isSearchIncident'
                                class='btn btn-link btn-sm p-0 ms-auto'
                                :disabled='loadingTargets'
                                @click='loadFeatureTargets()'
                            >
                                {{ loadingTargets ? 'Loading…' : 'Refresh' }}
                            </button>
                        </label>
                        <select
                            v-model='debriefForm.segmentUid'
                            class='form-select form-select-sm'
                            :disabled='!!editingKey'
                        >
                            <option value=''>
                                — select {{ targetNoun.toLowerCase() }} —
                            </option>
                            <option
                                v-for='t in targets'
                                :key='t.uid'
                                :value='t.uid'
                            >
                                {{ t.label }}{{ t.detail ? ` · ${t.detail}` : '' }}
                            </option>
                        </select>
                    </div>
                    <div
                        v-if='isSearchIncident'
                        class='col-md-2'
                    >
                        <TablerInput
                            v-model='debriefForm.pod'
                            label='POD %'
                            placeholder='0–100'
                        />
                    </div>
                    <div :class='isSearchIncident ? "col-md-2" : "col-md-4"'>
                        <TablerInput
                            v-model='debriefForm.coverage'
                            label='Completed %'
                            placeholder='100'
                        />
                    </div>
                    <div class='col-md-2'>
                        <label class='form-label'>OP</label>
                        <select
                            v-model.number='debriefForm.opNumber'
                            class='form-select form-select-sm'
                            :disabled='!!editingKey'
                        >
                            <option
                                v-for='op in registry'
                                :key='op.opNumber'
                                :value='op.opNumber'
                            >
                                OP{{ op.opNumber }}
                            </option>
                        </select>
                    </div>
                    <div class='col-md-6'>
                        <template v-if='debriefResourceOptions.length'>
                            <label class='form-label'>Resource / Team</label>
                            <select
                                v-model='debriefForm.resource'
                                class='form-select form-select-sm'
                            >
                                <option value=''>
                                    — select resource —
                                </option>
                                <option
                                    v-for='r in debriefResourceOptions'
                                    :key='r'
                                    :value='r'
                                >
                                    {{ r }}
                                </option>
                            </select>
                        </template>
                        <TablerInput
                            v-else
                            v-model='debriefForm.resource'
                            label='Resource / Team'
                            placeholder='Team 3, K9-1, …'
                        />
                    </div>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='debriefForm.notes'
                            label='Notes'
                        />
                    </div>
                </div>

                <!-- ── ICS 204A details (#17) — search incidents only; collapsed so a quick debrief stays quick ── -->
                <div
                    v-if='isSearchIncident'
                    class='border rounded-3 mt-2'
                >
                    <button
                        type='button'
                        class='btn btn-link w-100 d-flex align-items-center gap-2 text-white text-decoration-none px-2 py-1'
                        :aria-expanded='ics204aOpen'
                        @click='toggleIcs204a'
                    >
                        <IconChevronDown
                            v-if='ics204aOpen'
                            :size='16'
                            :stroke-width='1.5'
                        />
                        <IconChevronRight
                            v-else
                            :size='16'
                            :stroke-width='1.5'
                        />
                        <span class='small text-uppercase'>ICS 204A details</span>
                        <span class='small text-white-50 ms-auto'>
                            {{ ics204aFilledCount ? `${ics204aFilledCount} filled in` : 'optional' }}
                        </span>
                    </button>
                    <div
                        v-if='ics204aOpen'
                        class='px-2 pb-2'
                    >
                        <div class='row g-2'>
                            <div class='col-md-3'>
                                <TablerInput
                                    v-model='ics204aForm.taskNumber'
                                    label='Task #'
                                />
                            </div>
                            <div class='col-md-5'>
                                <TablerInput
                                    v-model='ics204aForm.taskName'
                                    label='Task name'
                                />
                            </div>
                            <div class='col-md-4'>
                                <label class='form-label'>Date / time completed</label>
                                <input
                                    v-model='ics204aForm.completedAt'
                                    type='datetime-local'
                                    class='form-control form-control-sm'
                                >
                            </div>
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='ics204aForm.teamLeader'
                                    label='Team leader'
                                />
                                <label class='form-check mt-1 mb-0'>
                                    <input
                                        type='checkbox'
                                        class='form-check-input'
                                        :checked='Boolean(ics204aForm.teamLeaderSignedAt)'
                                        :disabled='!ics204aForm.teamLeader.trim()'
                                        @change='onTeamLeaderSign(($event.target as HTMLInputElement).checked)'
                                    >
                                    <span class='form-check-label small'>
                                        {{ ics204aForm.teamLeaderSignedAt
                                            ? `Signed: /S/ ${ics204aForm.teamLeader.trim()} (${shortDt(ics204aForm.teamLeaderSignedAt)})`
                                            : 'Team leader signs (prints /S/ and their name on the 204A)' }}
                                    </span>
                                </label>
                            </div>
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='ics204aForm.debriefedBy'
                                    label='Debriefed by (Planning)'
                                />
                            </div>
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='ics204aForm.podResponsive'
                                    label='POD % if responsive'
                                    placeholder='0–100'
                                />
                            </div>
                            <div class='col-md-6'>
                                <TablerInput
                                    v-model='ics204aForm.podUnresponsive'
                                    label='POD % if non-responsive'
                                    placeholder='0–100'
                                />
                            </div>
                            <div class='col-12 form-text mt-0'>
                                The POD % above is the Estimated POD and the only one used by CASIE.
                                These two are recorded and printed on the 204A.
                            </div>
                            <!-- Marker / area picker (#17 phase 2) -->
                            <div class='col-12'>
                                <div class='border rounded-3 p-2'>
                                    <div class='d-flex align-items-center gap-2 mb-1'>
                                        <span class='small fw-bold'>Add from the OP{{ debriefForm.opNumber }} map</span>
                                        <span class='form-text my-0'>Markers and areas on the FIELD DataSync, each with a note.</span>
                                        <button
                                            type='button'
                                            class='btn btn-link btn-sm p-0 ms-auto'
                                            :disabled='loadingPickItems'
                                            @click='loadPickItems'
                                        >
                                            {{ loadingPickItems ? 'Loading…' : (pickItemsLoaded ? 'Refresh' : 'Show markers and areas') }}
                                        </button>
                                    </div>
                                    <div
                                        v-if='pickError'
                                        class='small text-warning'
                                    >
                                        {{ pickError }}
                                    </div>
                                    <div
                                        v-else-if='pickItemsLoaded && !pickItems.length'
                                        class='small text-white-50'
                                    >
                                        No named markers or areas on the OP{{ debriefForm.opNumber }} DataSync yet.
                                    </div>
                                    <div
                                        v-for='item in pickItems'
                                        :key='item.uid'
                                        class='d-flex flex-wrap align-items-center gap-2 py-1 border-top small'
                                    >
                                        <span
                                            class='badge'
                                            :class='item.kind === "area" ? "bg-purple-lt" : "bg-azure-lt"'
                                        >{{ item.kind }}</span>
                                        <span class='fw-bold'>{{ item.callsign }}</span>
                                        <span
                                            v-if='item.time'
                                            class='text-white-50'
                                        >{{ shortDt(item.time) }}</span>
                                        <button
                                            type='button'
                                            class='btn btn-link btn-sm p-0'
                                            title='Center the map on this item'
                                            @click='flyToCandidate(item.uid)'
                                        >
                                            locate
                                        </button>
                                        <input
                                            v-model='pickNotes[item.uid]'
                                            type='text'
                                            class='form-control form-control-sm flex-grow-1'
                                            style='min-width: 10rem; width: auto'
                                            placeholder='Note'
                                            :aria-label='`Note for ${item.callsign}`'
                                        >
                                        <div
                                            class='btn-group btn-group-sm'
                                            role='group'
                                            :aria-label='`Add ${item.callsign} to`'
                                        >
                                            <button
                                                v-for='t in PICK_TARGETS'
                                                :key='t.key'
                                                type='button'
                                                class='btn btn-outline'
                                                :class='t.color'
                                                :title='`Add a line to ${t.box}`'
                                                @click='addPick(item, t.key)'
                                            >
                                                + {{ t.label }}
                                            </button>
                                        </div>
                                        <button
                                            v-if='pickAdded[item.uid]?.includes("clues")'
                                            type='button'
                                            class='btn btn-link btn-sm p-0'
                                            :disabled='!currentOp'
                                            :title='currentOp ? "Open Add Influence of Clue so this clue can change the POAs" : "Add Influence of Clue needs an active OP"'
                                            @click='logPickAsClue(item)'
                                        >
                                            Log as Clue
                                        </button>
                                        <span
                                            v-if='pickAdded[item.uid]?.length'
                                            class='text-success'
                                        >added to {{ pickAdded[item.uid].map((k) => PICK_TARGETS.find((t) => t.key === k)?.label).join(', ') }}</span>
                                    </div>
                                </div>
                            </div>
                            <div
                                v-for='box in ICS204A_TEXT_BOXES'
                                :key='box.key'
                                class='col-12'
                            >
                                <label class='form-label'>{{ box.label }}</label>
                                <textarea
                                    v-model='ics204aForm[box.key]'
                                    class='form-control form-control-sm'
                                    rows='2'
                                />
                            </div>
                            <div class='col-12 form-text mt-0'>
                                Map attached: {{ ics204aMapAttached ? 'Y (a GPS track is attached)' : 'attach a GPS track from the Assignment Status List and the 204A shows Y' }}.
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    v-if='debriefAssignment'
                    class='form-text mt-2 mb-0'
                >
                    Debrief for the OP{{ debriefAssignment.opNumber }} assignment of
                    {{ debriefAssignment.team || 'an unassigned resource' }} on {{ debriefAssignment.label }}.
                    <button
                        v-if='!editingKey'
                        type='button'
                        class='btn btn-link btn-sm p-0 align-baseline'
                        title='Record this as a debrief not tied to the assignment'
                        @click='debriefForm.assignmentId = ""'
                    >
                        Unlink
                    </button>
                </div>
                <div class='d-flex align-items-center gap-2 mt-2'>
                    <button
                        class='btn btn-primary'
                        :disabled='busy || !debriefForm.segmentUid'
                        @click='onRecordDebrief()'
                    >
                        {{ editingKey ? 'Save Correction' : 'Record Completed Assignment' }}
                    </button>
                    <button
                        v-if='editingKey'
                        class='btn btn-link btn-sm'
                        :disabled='busy'
                        @click='cancelEdit'
                    >
                        Cancel edit
                    </button>
                </div>

                <!-- ── Same resource already debriefed this segment this OP ── -->
                <div
                    v-if='duplicatePrompt'
                    class='cloudtak-accent border border-warning rounded-3 mt-3 p-3'
                >
                    <p class='text-uppercase text-warning small mb-1'>
                        {{ duplicatePrompt.existing.resource }} already has a debrief on
                        {{ duplicatePrompt.existing.label || segmentLabel(duplicatePrompt.existing.segmentUid) }}
                        in OP{{ duplicatePrompt.existing.opNumber }}
                    </p>
                    <p class='form-text mt-0 mb-2'>
                        Recorded {{ shortDt(duplicatePrompt.existing.recordedAt || '') }}<span
                            v-if='duplicatePrompt.existing.pod !== undefined'
                        > · POD {{ duplicatePrompt.existing.pod }}%</span><span
                            v-if='duplicatePrompt.existing.coverage !== undefined'
                        > ({{ Math.round(duplicatePrompt.existing.coverage * 100) }}% completed)</span>.
                        Each debrief counts as a separate search in the POD rollup, so a
                        correction entered as a new debrief would be counted twice.
                    </p>
                    <div class='d-flex flex-wrap gap-2'>
                        <button
                            class='btn btn-primary btn-sm'
                            :disabled='busy'
                            @click='onDuplicateReplace'
                        >
                            {{ busy ? 'Working…' : 'Replace it' }}
                        </button>
                        <button
                            class='btn btn-outline-secondary btn-sm'
                            :disabled='busy'
                            @click='onDuplicateAddAnother'
                        >
                            Add as another sortie
                        </button>
                        <button
                            class='btn btn-link btn-sm'
                            :disabled='busy'
                            @click='duplicatePrompt = null'
                        >
                            Cancel
                        </button>
                    </div>
                </div>

                <!-- ── Incomplete-segment split (ISM) — inline, map stays usable ── -->
                <div
                    v-if='splitPrompt'
                    class='cloudtak-accent border border-warning rounded-3 mt-3 p-3'
                >
                    <p class='text-uppercase text-warning small mb-1'>
                        Split {{ splitPrompt.label }} — only {{ splitPrompt.completedPct }}% completed
                    </p>
                    <p class='form-text mt-0 mb-2'>
                        The map stays live: edit {{ splitPrompt.label }}'s boundary on the MGMT
                        sync down to the searched portion, draw the remainder as
                        <strong>{{ splitNewName }}</strong>, then hit Refresh and select it below.
                        The searched portion keeps the POD; the remainder takes the rest of the POA.
                    </p>
                    <div class='row g-2'>
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='splitRetainedPct'
                                label='POA retained in searched portion (%)'
                            />
                            <div class='form-text'>
                                Remainder gets {{ splitRemainderPct }}%.
                            </div>
                        </div>
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='splitNewName'
                                label='New segment name'
                            />
                        </div>
                        <div class='col-md-4'>
                            <label class='form-label d-flex align-items-center'>
                                Remainder polygon
                                <button
                                    class='btn btn-link btn-sm p-0 ms-auto'
                                    :disabled='loadingRemainder'
                                    @click='loadRemainderCandidates'
                                >
                                    {{ loadingRemainder ? 'Loading…' : 'Refresh' }}
                                </button>
                            </label>
                            <div
                                v-if='!remainderCandidates.length'
                                class='text-muted small'
                            >
                                No unregistered polygons found yet.
                            </div>
                            <label
                                v-for='p in remainderCandidates'
                                :key='p.uid'
                                class='form-check d-flex align-items-center gap-2 mb-1'
                            >
                                <input
                                    v-model='selectedRemainderUid'
                                    type='radio'
                                    class='form-check-input'
                                    :value='p.uid'
                                >
                                <span class='form-check-label small'>
                                    {{ p.callsign }}
                                    <span class='text-muted'>· {{ formatSqMi(p.areaSqMi) }} mi² · {{ p.source }}</span>
                                </span>
                                <button
                                    class='btn btn-link btn-sm p-0 ms-auto'
                                    title='Center map on this polygon'
                                    @click.prevent='flyToCandidate(p.uid)'
                                >
                                    locate
                                </button>
                            </label>
                            <label class='form-check d-flex align-items-center gap-2 mb-1'>
                                <input
                                    v-model='selectedRemainderUid'
                                    type='radio'
                                    class='form-check-input'
                                    value=''
                                >
                                <span class='form-check-label small text-muted'>No polygon yet</span>
                            </label>
                        </div>
                    </div>
                    <div class='d-flex flex-wrap gap-2 mt-2'>
                        <button
                            class='btn btn-primary btn-sm'
                            :disabled='busy || !splitInputsValid'
                            @click='onSplitYes'
                        >
                            {{ busy ? 'Working…' : 'Split and record' }}
                        </button>
                        <button
                            class='btn btn-outline-secondary btn-sm'
                            :disabled='busy'
                            @click='onSplitNo'
                        >
                            Don't split — record partial coverage
                        </button>
                        <button
                            class='btn btn-link btn-sm'
                            :disabled='busy'
                            @click='splitPrompt = null'
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </TablerBorder>
        </template>
    </div>
</template>

<script setup lang='ts'>
import { dataSyncBtn } from '../../../lib/dataSyncStyle.ts';
import { computed, nextTick, onActivated, onDeactivated, onMounted, reactive, ref, watch } from 'vue';
import { useIncidentChanges } from '../../../composables/useIncidentChanges.ts';
import { OP_LIST_PREFIXES, touchesPrefixes } from '../../../lib/screenKeys.ts';
import { IconAlertTriangle, IconChevronDown, IconChevronRight, IconFileTypePdf, IconRoute, IconTrash } from '@tabler/icons-vue';
import { TablerBorder, TablerEnum, TablerInlineAlert, TablerInput } from '@tak-ps/vue-tabler';
import OverlayManager from '../../../host/overlay.ts';
import { useMapStore } from '../../../host/map-store.ts';
import { server } from '../../../host/std.ts';
import GroupSelect from '../../../host/group-select.ts';
import { useIncident, type ActiveMission } from '../../../composables/useIncident.ts';
import { usePluginSettings } from '../../../composables/usePluginSettings.ts';
import type {
    AssignmentKind,
    DebriefRecord,
    Ics204aDetails,
    OpAssignment,
    OpPeriodRegistryEntry,
} from '../../../domain/entities.ts';
import ProfileConfig from '../../../host/profile.ts';
import {
    appendIcs204aLine,
    fromLocalInput,
    ics204aFilename,
    ics204aLine,
    ics204aPdfData,
    ics204aMapItems,
    prefillIcs204a,
    suggestTask,
    toLocalInput,
    type Ics204aMapItem,
    type Ics204aPickTarget,
} from '../../../lib/ics204a.ts';
import { loadIapPlan, snapshotIapPlanAtClose, type IapAssignmentPlan } from '../../../lib/iapPlanPersistence.ts';
import { currentOpPeriod, isFieldActive, nextOpNumber, planningOpPeriod } from '../../../domain/registry.ts';
import {
    attachTrackFile,
    attachTrackLog,
    checkInSubscriber,
    activateOperationalPeriod,
    closeOperationalPeriod,
    correctDebrief,
    deleteDebrief,
    detachTrackLog,
    findSameResourceDebrief,
    planOperationalPeriod,
    addTaskAssignment,
    publishAssignments,
    recordDebrief,
} from '../../../domain/usecases.ts';
import {
    ASSIGNMENT_KINDS,
    assignmentKindLabel,
    hasMapObject,
    isAssignmentKind,
    isDebriefable,
} from '../../../domain/assignmentKind.ts';
import { debriefsForAssignment, ics204aFromValue } from '../../../domain/debrief.ts';
import {
    debriefKey,
    referencedTrackUids,
    trackLengthMiles,
    trackLogCallsign,
    type ParsedTrack,
} from '../../../domain/trackLog.ts';
import {
    candidateToTrack,
    createTrackContentsUploader,
    createTrackLogPublisher,
    listTrackCandidates,
    readTrackFile,
    TRACK_FILE_ACCEPT,
    type TrackCandidate,
} from '../../../lib/trackLogPersistence.ts';
import { addClueToMission, CLUE_AUTHENTICITY_OPTIONS } from '../../../lib/cluePersistence.ts';
import IapBuilder from './IapBuilder.vue';
import { createDebriefStore, debriefsFromSchema } from '../../../lib/debriefPersistence.ts';
import { flyToFeature } from '../../../lib/flyToFeature.ts';
import { areaSqMi, formatSqMi } from '../../../lib/geometryArea.ts';
import { loadSchemaSubscription, schemaMission } from '../../../lib/incidentSubscription.ts';
import { buildIcs204aPdf } from '../../../lib/ics204aPdf.ts';
import { downloadPdfBytes, uploadMissionFile } from '../../../lib/missionUpload.ts';
import { incidentTypeKeyword, parseIncidentTypeFromRecord } from '../../../lib/incidentType.ts';
import { deletePolygonFromMission, pushPolygonToMission } from '../../../lib/missionFeatures.ts';
import { carveSegmentRemainder } from '../../../lib/segmentSplit.ts';
import {
    createAssignmentStore,
    opAssignmentsFromSchema,
    createOpFeaturePublisher,
    createSegmentGeometrySource,
    listAssignableFeatures,
    publishIppToOp,
    type AssignableFeature,
} from '../../../lib/opAssignmentPersistence.ts';
import { resourceAssignmentsFromSchema } from '../../../lib/resourceAssignmentPersistence.ts';
import { isActiveResource, type ResourceAssignment } from '../../../lib/resourceAssignments.ts';
import { loadMissionSchema } from '../../../lib/missionSchema.ts';
import {
    buildTemplateKeywords,
    DEFAULT_TEMPLATE_ID,
    DEFAULT_TEMPLATE_NAME,
    listMissionTemplates,
    resolveSearchOpTemplate,
    withDefaultTemplate,
    type MissionTemplateItem,
} from '../../../lib/missionTemplates.ts';
import { createOpPeriodGateway } from '../../../lib/opPeriodGateway.ts';
import { pendingOpAssign, pendingOpDebrief, pendingResourcesOp, type PendingOpAssign } from '../../../lib/pendingOpAssign.ts';
import { createRegistryStore } from '../../../lib/registryPersistence.ts';
import { attachOpToIncidentEvent, endFieldEvent, startFieldEvent } from '../../../lib/coreEvents.ts';
import { segmentsFromSchema, type SegmentMap } from '../../../lib/segmentsPersistence.ts';
import { registryFromSchemaValue } from '../../../domain/registry.ts';
import { drawnSegmentUids, UNDRAWN_EXPLAINER } from '../../../lib/declaredSegments.ts';
import { letterScaleClass, letterScaleLegendClass } from '../../../lib/letterScale.ts';
import { localDateTimeLabel } from '../../../lib/localTime.ts';
import '../../letterScale.css';
import { loadSubscription } from '../../../lib/offline.ts';

const { activeMission, isSearchIncident, selectKeyGuarded } = useIncident();
const { searchOpTemplateId } = usePluginSettings();

// ── Search vs. non-search ───────────────────────────────────────────────────
// Everything in this pane is type-agnostic except POD and the CASIE rollup.
// Search incidents task registered segments and report a probability of
// detection; every other type tasks any CoT on the map and just reports what
// was worked (Paul, 2026-08-30). One code path, one data shape.

/** Assignable targets: registered segments on a search, live CoTs otherwise. */
const featureTargets = ref<AssignableFeature[]>([]);
const loadingTargets = ref(false);

const targets = computed<{ uid: string; label: string; detail?: string }[]>(() => {
    if (isSearchIncident.value) {
        // Declared segments wait for their polygon before they can be tasked (#29).
        return drawnSegmentUids(segments.value).map((uid) => ({ uid, label: segmentLabel(uid) }));
    }
    return featureTargets.value.map((f) => ({
        uid: f.uid,
        label: f.callsign,
        detail: `${f.kind} · ${f.source}`,
    }));
});

const targetNoun = computed(() => (isSearchIncident.value ? 'Segment' : 'Map feature'));

async function loadFeatureTargets(force = false): Promise<void> {
    const mission = activeMission.value;
    // A search incident lists map features only for non-search assignments (#35).
    if (!mission || (isSearchIncident.value && !force)) return;
    loadingTargets.value = true;
    try {
        featureTargets.value = await listAssignableFeatures(mission, currentOp.value ?? undefined);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        loadingTargets.value = false;
    }
}

const registry = ref<OpPeriodRegistryEntry[]>([]);
const segments = ref<SegmentMap>({});
const debriefs = ref<DebriefRecord[]>([]);
const assignments = ref<OpAssignment[]>([]);
/**
 * One row per assignment: its type, a segment (or map feature, or NO_MAP for
 * work with none, #35), its team, and details.
 */
interface AssignRow { key: number; kind: AssignmentKind; segmentUid: string; team: string; details: string }
/** Target value for an assignment with no map object. */
const NO_MAP = '__no-map__';
let assignRowSeq = 0;
function blankAssignRow(): AssignRow {
    // Non-search incidents keep untyped rows: none of their work is search math.
    return { key: ++assignRowSeq, kind: isSearchIncident.value ? 'search' : 'other', segmentUid: '', team: '', details: '' };
}
const assignRows = ref<AssignRow[]>([blankAssignRow()]);
const readyAssignRows = computed(() => assignRows.value.filter((r) =>
    r.segmentUid && (r.segmentUid !== NO_MAP || r.details.trim())));

/** Search rows pick a segment; the others a map feature that is not a segment, or none. */
function rowTargets(row: AssignRow): { uid: string; label: string; detail?: string }[] {
    if (!isSearchIncident.value || row.kind === 'search') return targets.value;
    const registered = new Set(segmentUids.value);
    return featureTargets.value
        .filter((f) => !registered.has(f.uid))
        .map((f) => ({ uid: f.uid, label: f.callsign, detail: `${f.kind} · ${f.source}` }));
}
function rowTargetNoun(row: AssignRow): string {
    return isSearchIncident.value && row.kind !== 'search' ? 'Map feature' : targetNoun.value;
}
// The incident type can arrive after the first row was made; untouched rows follow it.
watch(isSearchIncident, (search) => {
    for (const row of assignRows.value) {
        if (!row.segmentUid && !row.details.trim()) row.kind = search ? 'search' : 'other';
    }
});
function setRowKind(row: AssignRow, value: string): void {
    if (!isAssignmentKind(value) || value === row.kind) return;
    const wasSearch = row.kind === 'search';
    row.kind = value;
    // A segment belongs to search work only; a feature or none to the rest.
    if (wasSearch || value === 'search') row.segmentUid = '';
    if (value !== 'search' && !featureTargets.value.length && !loadingTargets.value) void loadFeatureTargets(true);
}
/**
 * Several resources may work one segment in an OP (a ground team and a
 * helicopter), each its own assignment; the same segment and resource twice
 * is one assignment, so two rows may not repeat that pair.
 */
const sameTeam = (a: string | undefined, b: string | undefined) => (a ?? '').trim() === (b ?? '').trim();
function duplicateRow(row: AssignRow): boolean {
    return !!row.segmentUid && row.segmentUid !== NO_MAP && assignRows.value.some(
        (r) => r.key !== row.key && r.segmentUid === row.segmentUid && sameTeam(r.team, row.team),
    );
}
function opAssignmentsOn(uid: string) {
    return assignments.value.filter((a) => a.opNumber === currentOp.value?.opNumber && a.segmentUid === uid);
}
function publishedSameResource(row: AssignRow): boolean {
    return !!row.segmentUid && row.segmentUid !== NO_MAP && opAssignmentsOn(row.segmentUid).some((a) => sameTeam(a.team, row.team));
}
function otherResourcesOn(row: AssignRow): string[] {
    if (!row.segmentUid || row.segmentUid === NO_MAP) return [];
    return opAssignmentsOn(row.segmentUid)
        .filter((a) => !sameTeam(a.team, row.team))
        .map((a) => a.team?.trim() || 'unassigned');
}
function addAssignRow(): void {
    assignRows.value.push(blankAssignRow());
}
function removeAssignRow(key: number): void {
    assignRows.value = assignRows.value.filter((r) => r.key !== key);
    if (!assignRows.value.length) assignRows.value = [blankAssignRow()];
}
const subscribers = ref<{ clientUid: string; username: string; role: string }[]>([]);
const opChannels = ref<string[]>([]);

const loadingRegistry = ref(false);
const loadingSubscribers = ref(false);
const busy = ref(false);
const error = ref('');
const notice = ref('');

const gateway = createOpPeriodGateway();

const missionTemplates = ref<MissionTemplateItem[]>([]);
const templatesLoading = ref(false);
const selectedOpTemplateId = ref(DEFAULT_TEMPLATE_ID);

const pickerTemplates = computed(() => withDefaultTemplate(missionTemplates.value));
const searchOpTemplateName = computed(() =>
    resolveSearchOpTemplate(missionTemplates.value, searchOpTemplateId.value)?.name ?? '',
);
const opTemplateOptions = computed(() =>
    pickerTemplates.value.map((item) => item.name),
);
const opTemplateLabel = computed({
    get: () => pickerTemplates.value.find((item) => item.id === selectedOpTemplateId.value)?.name
        ?? DEFAULT_TEMPLATE_NAME,
    set: (name: string) => {
        const found = pickerTemplates.value.find((item) => item.name === name);
        selectedOpTemplateId.value = found?.id ?? DEFAULT_TEMPLATE_ID;
    },
});

async function loadMissionTemplates(): Promise<void> {
    templatesLoading.value = true;
    try {
        missionTemplates.value = await listMissionTemplates();
    } catch {
        missionTemplates.value = [];
    } finally {
        templatesLoading.value = false;
    }
}

function opCreateKeywords(): string[] {
    const keywords: string[] = [];
    const type = activeMission.value?.incidentType;
    if (type) keywords.push(incidentTypeKeyword(type));
    const template = isSearchIncident.value
        ? resolveSearchOpTemplate(missionTemplates.value, searchOpTemplateId.value)
        : pickerTemplates.value.find((item) => item.id === selectedOpTemplateId.value);
    for (const keyword of buildTemplateKeywords(template)) {
        if (!keywords.includes(keyword)) keywords.push(keyword);
    }
    return keywords;
}

/** The OP the field currently works in (never a planning OP). */
const activeOp = computed(() => currentOpPeriod(registry.value));
const activeOps = computed(() => registry.value.filter(isFieldActive));
const planningOp = computed(() => planningOpPeriod(registry.value));
/** OP chosen with "Work on"; null = default. */
const workingOpGuid = ref<string | null>(null);
/**
 * The OP that assignments, roster, clues and IPP on this screen apply to:
 * the one picked with "Work on", else the field's current OP, else the OP
 * being planned.
 */
const currentOp = computed(() => {
    const picked = registry.value.find((e) => e.guid === workingOpGuid.value && e.status !== 'closed');
    return picked ?? activeOp.value ?? planningOp.value;
});
const confirmOp = ref<{ kind: 'activate' | 'close'; guid: string } | null>(null);

function statusBadgeClass(status: string): string {
    if (status === 'closed') return 'bg-secondary-lt text-secondary';
    if (status === 'planning') return 'bg-warning-lt text-warning';
    return 'bg-success-lt text-success';
}
const nextOp = computed(() => nextOpNumber(registry.value));
const segmentUids = computed(() => Object.keys(segments.value));
const undrawnSegmentCount = computed(() => segmentUids.value.length - drawnSegmentUids(segments.value).length);
const resources = ref<ResourceAssignment[]>([]);
/**
 * Resource identifiers assigned (in the Resources screen) to the current OP,
 * excluding demobilized/cancelled resources.
 */
const opResourceOptions = computed(() => {
    const op = currentOp.value;
    if (!op) return [];
    return resources.value
        .filter((r) => r.opNumber === op.opNumber && r.resourceIdentifier.trim() && isActiveResource(r))
        .map((r) => r.resourceIdentifier.trim());
});
/** Same idea for the debrief form, but keyed to the OP selected there. */
const debriefResourceOptions = computed(() => {
    const options = resources.value
        .filter((r) => r.opNumber === debriefForm.opNumber && r.resourceIdentifier.trim() && isActiveResource(r))
        .map((r) => r.resourceIdentifier.trim());
    // A record being corrected may name a resource since demobilized - keep it
    // selectable, or the dropdown would silently blank it.
    const current = debriefForm.resource.trim();
    if (options.length && current && !options.includes(current)) options.push(current);
    return options;
});
const assignedThisOp = computed(() => new Set(
    assignments.value
        .filter((a) => a.opNumber === currentOp.value?.opNumber)
        .map((a) => a.segmentUid),
));

const debriefForm = reactive({
    segmentUid: '',
    pod: '',
    coverage: '',
    opNumber: 1,
    resource: '',
    notes: '',
    /** Set when the form was filled from the Assignment Status List (#21). */
    assignmentId: '',
});

// ---- ICS 204A details (#17) ------------------------------------------------
const ICS204A_TEXT_BOXES = [
    { key: 'actions', label: 'What the team actually did (include times and GPS coordinates if available)' },
    { key: 'clues', label: 'Clues / items discovered (time and location)' },
    { key: 'clueStatus', label: 'Current status of clues / items' },
    { key: 'gaps', label: 'Difficulties or gaps in coverage' },
    { key: 'hazards', label: 'Hazards or dangers in the search area' },
    { key: 'suggestions', label: 'Suggestions, ideas, recommendations' },
] as const;

function blankIcs204aForm(): Record<keyof Ics204aDetails, string> {
    return {
        taskNumber: '', taskName: '', teamLeader: '', teamLeaderSignedAt: '', debriefedBy: '', completedAt: '',
        podResponsive: '', podUnresponsive: '',
        actions: '', clues: '', clueStatus: '', gaps: '', hazards: '', suggestions: '',
    };
}

const ics204aForm = reactive(blankIcs204aForm());
const ics204aOpen = ref(false);
const myCallsign = ref('');

const ics204aFilledCount = computed(() => Object.values(ics204aForm).filter((v) => v.trim()).length);
const ics204aMapAttached = computed(() => Boolean(
    editingKey.value && debriefs.value.find((d) => debriefKey(d) === editingKey.value)?.tracks?.length,
));

/** The name the team leader signed as; changing the name clears the signature. */
let signedAs = '';

function onTeamLeaderSign(checked: boolean): void {
    signedAs = checked ? ics204aForm.teamLeader.trim() : '';
    ics204aForm.teamLeaderSignedAt = checked ? new Date().toISOString() : '';
}

watch(() => ics204aForm.teamLeader, (name) => {
    if (ics204aForm.teamLeaderSignedAt && name.trim() !== signedAs) ics204aForm.teamLeaderSignedAt = '';
});

function setIcs204aForm(details: Ics204aDetails | undefined): void {
    signedAs = details?.teamLeaderSignedAt ? details.teamLeader?.trim() ?? '' : '';
    const blank = blankIcs204aForm();
    for (const key of Object.keys(blank) as (keyof Ics204aDetails)[]) {
        const v = details?.[key];
        blank[key] = v === undefined ? '' : String(v);
    }
    blank.completedAt = details?.completedAt ? toLocalInput(details.completedAt) : '';
    Object.assign(ics204aForm, blank);
}

/** The 204A details as entered, or null when every box is empty. */
function ics204aFromForm(): Ics204aDetails | null {
    const local = ics204aForm.completedAt.trim();
    return ics204aFromValue({ ...ics204aForm, completedAt: local ? fromLocalInput(local) : '' });
}

async function loadMyCallsign(): Promise<string> {
    if (myCallsign.value) return myCallsign.value;
    try {
        const profile = await ProfileConfig.fetch();
        myCallsign.value = (profile as { tak_callsign?: string }).tak_callsign?.trim() ?? '';
    } catch { /* leave it for the user to type */ }
    return myCallsign.value;
}

// Marker / area picker: lines for clues, hazards and gaps (#17 phase 2).
const PICK_TARGETS: { key: Ics204aPickTarget; label: string; box: string; color: string }[] = [
    { key: 'clues', label: 'Clue', box: 'Clues / items discovered', color: 'btn-blue' },
    { key: 'hazards', label: 'Hazard', box: 'Hazards or dangers', color: 'btn-red' },
    // Tabler's yellow is amber (#f59f00).
    { key: 'gaps', label: 'Gap', box: 'Difficulties or gaps in coverage', color: 'btn-yellow' },
];
const pickItems = ref<Ics204aMapItem[]>([]);
const pickItemsLoaded = ref(false);
const loadingPickItems = ref(false);
const pickError = ref('');
const pickNotes = reactive<Record<string, string>>({});
const pickAdded = reactive<Record<string, Ics204aPickTarget[]>>({});

function resetPicker(): void {
    pickItems.value = [];
    pickItemsLoaded.value = false;
    pickError.value = '';
    for (const k of Object.keys(pickNotes)) delete pickNotes[k];
    for (const k of Object.keys(pickAdded)) delete pickAdded[k];
}

// Another OP means another DataSync: the list no longer applies.
watch(() => debriefForm.opNumber, resetPicker);

/** Named markers and areas on the debrief OP's FIELD DataSync. */
async function loadPickItems(): Promise<void> {
    const op = registry.value.find((o) => o.opNumber === debriefForm.opNumber);
    pickError.value = '';
    if (!op) {
        pickError.value = `OP${debriefForm.opNumber} is not in the registry, so there is no DataSync to list.`;
        return;
    }
    loadingPickItems.value = true;
    try {
        const sub = await loadSubscription(op.guid, { missiontoken: op.ownerToken || undefined, reload: false });
        const feats = await sub.feature.list({ refresh: true }) as unknown as Parameters<typeof ics204aMapItems>[0];
        // Leave out the assignment polygons and the GPS tracks already filed.
        const exclude = referencedTrackUids(debriefs.value);
        for (const a of assignments.value) if (a.opFeatureUid) exclude.add(a.opFeatureUid);
        pickItems.value = ics204aMapItems(feats, exclude);
        pickItemsLoaded.value = true;
    } catch (err) {
        pickError.value = err instanceof Error ? err.message : String(err);
    } finally {
        loadingPickItems.value = false;
    }
}

function addPick(item: Ics204aMapItem, target: Ics204aPickTarget): void {
    const line = ics204aLine(item, item.time ? shortDt(item.time) : '', pickNotes[item.uid] ?? '');
    ics204aForm[target] = appendIcs204aLine(ics204aForm[target], line);
    const added = pickAdded[item.uid] ?? [];
    if (!added.includes(target)) pickAdded[item.uid] = [...added, target];
}

/** Open Add Influence of Clue for a picked clue, so it can change the POAs. */
function logPickAsClue(item: Ics204aMapItem): void {
    openClueForm();
    if (!clueFormOpen.value) return;
    const note = pickNotes[item.uid]?.trim();
    clueForm.description = note ? `${item.callsign} — ${note}` : item.callsign;
    if (registry.value.some((o) => o.opNumber === debriefForm.opNumber)) clueForm.opNumber = debriefForm.opNumber;
    void nextTick(() => document.getElementById('im-clue-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

// ICS 204A PDF for a recorded debrief (#17 phase 3).
const pdfPanelKey = ref<string | null>(null);
const pdfBusy = ref(false);

function togglePdfPanel(d: DebriefRecord): void {
    const key = debriefKey(d);
    pdfPanelKey.value = pdfPanelKey.value === key ? null : key;
}

function ics204aFilenameFor(d: DebriefRecord): string {
    return ics204aFilename(d, segmentLabel(d.segmentUid));
}

async function ics204aBytes(d: DebriefRecord): Promise<Uint8Array> {
    const incident = activeMission.value?.name ?? '';
    return buildIcs204aPdf(ics204aPdfData(d, incident, segmentLabel(d.segmentUid)));
}

async function downloadIcs204a(d: DebriefRecord): Promise<void> {
    pdfBusy.value = true;
    error.value = ''; notice.value = '';
    try {
        downloadPdfBytes(await ics204aBytes(d), ics204aFilenameFor(d));
        notice.value = `Downloaded ${ics204aFilenameFor(d)}.`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        pdfBusy.value = false;
    }
}

async function uploadIcs204a(d: DebriefRecord): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    pdfBusy.value = true;
    error.value = ''; notice.value = '';
    try {
        const planning = schemaMission(mission);
        await uploadMissionFile(planning.guid, ics204aFilenameFor(d), await ics204aBytes(d), { missionToken: planning.missionToken });
        notice.value = `Added ${ics204aFilenameFor(d)} to the MGMT DataSync (${planning.name}).`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        pdfBusy.value = false;
    }
}

/** Opening the section on a hand-entered debrief fills who and when, if blank. */
async function toggleIcs204a(): Promise<void> {
    ics204aOpen.value = !ics204aOpen.value;
    if (!ics204aOpen.value || editingKey.value) return;
    applyTaskSuggestion();
    if (!ics204aForm.completedAt) ics204aForm.completedAt = toLocalInput(new Date().toISOString());
    if (!ics204aForm.debriefedBy) ics204aForm.debriefedBy = await loadMyCallsign();
}

/** What applyTaskSuggestion last wrote, so typed or ICS 204 text is left alone. */
let suggestedTask = { taskNumber: '', taskName: '' };

/** Fill Task # and Task name from the segment, OP and team (#75). */
function applyTaskSuggestion(): void {
    // A record being corrected keeps what was saved with it.
    if (editingKey.value || !isSearchIncident.value) return;
    // Only into 204A details that are open or already started: a plain POD entry gets none.
    if (!ics204aOpen.value && !debriefForm.assignmentId && !ics204aFilledCount.value) return;
    const uid = debriefForm.segmentUid;
    const next = uid
        ? suggestTask(debriefForm.opNumber, segmentLabel(uid), debriefForm.resource)
        : { taskNumber: '', taskName: '' };
    for (const key of ['taskNumber', 'taskName'] as const) {
        if (!ics204aForm[key] || ics204aForm[key] === suggestedTask[key]) ics204aForm[key] = next[key];
    }
    suggestedTask = next;
}

watch(() => [debriefForm.segmentUid, debriefForm.opNumber, debriefForm.resource], applyTaskSuggestion);

/** Debrief from an assignment: task name and team leader from its ICS 204, who and when. */
async function prefillIcs204aFor(a: OpAssignment): Promise<void> {
    const mission = activeMission.value;
    let plans: IapAssignmentPlan[] = [];
    try {
        if (mission?.mgmt) plans = (await loadIapPlan(mission, a.opNumber))?.assignments ?? [];
    } catch { /* no saved IAP: the rest still fills */ }
    const callsign = await loadMyCallsign();
    // The user may have moved on to another assignment while this loaded.
    if (debriefForm.assignmentId !== (a.id ?? '') || debriefForm.segmentUid !== a.segmentUid) return;
    setIcs204aForm(prefillIcs204a(a, plans, callsign, new Date().toISOString()));
    applyTaskSuggestion();
}

/** The assignment the debrief form is filled from, if any. */
const debriefAssignment = computed(() => (debriefForm.assignmentId
    ? assignments.value.find((a) => a.id === debriefForm.assignmentId) ?? null
    : null));

// Changing the segment or OP means it is no longer that assignment's debrief.
watch(() => [debriefForm.segmentUid, debriefForm.opNumber] as const, ([uid, op]) => {
    const a = debriefAssignment.value;
    if (a && (a.segmentUid !== uid || a.opNumber !== op)) debriefForm.assignmentId = '';
});

interface StatusRow {
    key: string;
    opNumber: number;
    label: string;
    team: string;
    /** Absent for a debrief that is not tied to any assignment. */
    assignment: OpAssignment | null;
    debriefs: DebriefRecord[];
}

/**
 * Assignment Status List (#23): every assignment with its debriefs, then any
 * debrief not tied to an assignment, in OP order. Each debrief appears once.
 */
const statusRows = computed<StatusRow[]>(() => {
    const claimed = new Set<string>();
    const rows: StatusRow[] = assignments.value.map((a, i) => {
        const mine = debriefsForAssignment(a, debriefs.value).filter((d) => !claimed.has(debriefKey(d)));
        for (const d of mine) claimed.add(debriefKey(d));
        return {
            key: `a-${a.id ?? i}`,
            opNumber: a.opNumber,
            label: a.label,
            team: a.team?.trim() ?? '',
            assignment: a,
            debriefs: mine,
        };
    });
    for (const d of debriefs.value) {
        const key = debriefKey(d);
        if (claimed.has(key)) continue;
        rows.push({
            key: `d-${key}`,
            opNumber: d.opNumber,
            label: d.label || segmentLabel(d.segmentUid),
            team: d.resource ?? '',
            assignment: null,
            debriefs: [d],
        });
    }
    return rows
        .map((row, i) => ({ row, i }))
        .sort((x, y) => x.row.opNumber - y.row.opNumber || x.i - y.i)
        .map(({ row }) => row);
});

/** A row can be debriefed when it is an assignment in an OP that still exists. */
function canDebrief(row: StatusRow): boolean {
    // Work with no map object has no segment or feature to record against (#35).
    return Boolean(row.assignment) && isDebriefable(row.assignment!)
        && registry.value.some((op) => op.opNumber === row.opNumber);
}

/** "Debriefed · POD 30%", plus how much was completed when it was partial. */
function debriefBadge(d: DebriefRecord): string {
    const parts = ['Debriefed'];
    if (d.pod !== undefined) parts.push(`POD ${d.pod}%`);
    if (d.coverage !== undefined && d.coverage < 1) parts.push(`${Math.round(d.coverage * 100)}% completed`);
    return parts.join(' · ');
}

const debriefHighlight = ref(false);
let debriefHighlightTimer: ReturnType<typeof setTimeout> | undefined;

/** Debrief link on an assignment row: fill the completed-assignment form and go to it. */
function startAssignmentDebrief(a: OpAssignment): void {
    splitPrompt.value = null;
    duplicatePrompt.value = null;
    deletingKey.value = null;
    editingKey.value = null;
    debriefForm.opNumber = a.opNumber;
    debriefForm.segmentUid = a.segmentUid;
    debriefForm.resource = a.team?.trim() ?? '';
    debriefForm.pod = '';
    debriefForm.coverage = '';
    debriefForm.notes = '';
    debriefForm.assignmentId = a.id ?? '';
    setIcs204aForm(undefined);
    if (isSearchIncident.value) void prefillIcs204aFor(a);
    goToDebriefForm();
}

/** Scroll to the completed-assignment form, focus its first field, flash its border. */
function goToDebriefForm(): void {
    void nextTick(() => {
        const el = document.getElementById('im-debrief-form');
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.querySelector<HTMLInputElement>('input:not([disabled])')?.focus({ preventScroll: true });
        debriefHighlight.value = true;
        clearTimeout(debriefHighlightTimer);
        debriefHighlightTimer = setTimeout(() => { debriefHighlight.value = false; }, 2000);
    });
}

function shortDt(iso: string): string {
    return localDateTimeLabel(iso);
}

function roleLabel(role: string): string {
    if (role === 'MISSION_OWNER') return 'owner';
    if (role === 'MISSION_SUBSCRIBER') return 'checked in';
    if (role === 'MISSION_READONLY_SUBSCRIBER') return 'read-only';
    return role || 'unknown';
}

/**
 * Human label for an assignment target. Segments first (search), then live map
 * features, then any label snapshotted on a past record — a non-search target
 * has no registry behind it, so the CoT may have been renamed or deleted since.
 */
function segmentLabel(uid: string): string {
    const segment = segments.value[uid]?.callsign;
    if (segment) return segment;
    const feature = featureTargets.value.find((f) => f.uid === uid);
    if (feature?.callsign) return feature.callsign;
    const recorded = debriefs.value.find((d) => d.segmentUid === uid && d.label);
    if (recorded?.label) return recorded.label;
    const assigned = assignments.value.find((a) => a.segmentUid === uid && a.label);
    return assigned?.label || uid;
}

async function missionChannels(guid: string): Promise<string[]> {
    try {
        const { data } = await server.GET('/api/marti/missions/{:guid}', {
            params: { path: { ':guid': guid }, query: { changes: false, logs: false } },
        });
        const groups = (data as { groups?: string | string[] } | undefined)?.groups;
        if (Array.isArray(groups)) return groups;
        if (typeof groups === 'string' && groups) return [groups];
    } catch {
        /* fall through */
    }
    return [];
}

async function refresh(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    loadingRegistry.value = true;
    error.value = '';
    try {
        await loadLists(mission);

        // Take any hand-off now (#71): channels, overlay and subscribers below are slow.
        const debriefOp = activeOp.value ?? currentOp.value ?? registry.value[registry.value.length - 1];
        // Debriefs belong to the OP the field worked, not the one being planned.
        if (debriefOp) debriefForm.opNumber = debriefOp.opNumber;
        loadingRegistry.value = false;
        applyHandOffs();
        dropHandOffs();

        if (!opChannels.value.length) {
            opChannels.value = await missionChannels(mission.guid);
        }
        if (!isSearchIncident.value) await loadFeatureTargets();
        if (!currentOp.value) await loadMissionTemplates();

        if (currentOp.value) {
            await ensureOpOverlay(currentOp.value);
            await refreshSubscribers();
        }
        await reopenRememberedIap();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        loadingRegistry.value = false;
    }
}

/**
 * "Assign in Operational Periods" on the Resources & Assignments board (#6):
 * work on that OP, and put the team into a new assignment row.
 */
function takePendingOpAssign(): PendingOpAssign | null {
    const p = pendingOpAssign.value;
    if (!p) return null;
    const op = registry.value.find((e) => e.opNumber === p.opNumber && e.status !== 'closed');
    if (!op) return null;
    pendingOpAssign.value = null;
    workingOpGuid.value = op.guid;
    return p;
}

/** "Complete / Debrief" on the board (#6): the assignment to debrief, if it still exists. */
function takePendingOpDebrief(): OpAssignment | null {
    const p = pendingOpDebrief.value;
    if (!p) return null;
    const team = p.team.toLowerCase();
    const found = assignments.value.find((a) => (p.assignmentId
        ? a.id === p.assignmentId
        : a.opNumber === p.opNumber && a.segmentUid === p.segmentUid && (a.team ?? '').trim().toLowerCase() === team));
    if (found) pendingOpDebrief.value = null;
    return found ?? null;
}

/** Act on whatever the Resources board left for this screen (#6, #71). */
function applyHandOffs(): boolean {
    const pending = takePendingOpAssign();
    if (pending) fillPendingTeam(pending.team);
    const debrief = takePendingOpDebrief();
    if (debrief) startAssignmentDebrief(debrief);
    return !!debrief;
}

/** After the lists are current, a hand-off that still does not fit is discarded. */
function dropHandOffs(): void {
    pendingOpAssign.value = null;
    pendingOpDebrief.value = null;
}

function fillPendingTeam(team: string): void {
    // A row already waiting for a team (segment picked or not) takes it.
    const empty = assignRows.value.find((r) => !r.team.trim());
    if (empty) empty.team = team;
    else assignRows.value.push({ ...blankAssignRow(), team });
    void nextTick(() => {
        document.getElementById('im-op-assign')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
}

/**
 * Reload just the lists (OPs, segments, debriefs, assignments, resources)
 * after another manager changed them. Leaves the forms, notices and errors
 * alone, so nothing being typed is lost.
 */
/**
 * Every list on this screen lives in the one mission schema, so read it once:
 * a read per list made the hand-off from Resources visibly slow (#71).
 */
async function loadLists(mission: ActiveMission): Promise<void> {
    const sub = await loadSchemaSubscription(mission);
    const { schema } = await loadMissionSchema(sub);
    registry.value = registryFromSchemaValue(schema.tak_missions);
    segments.value = segmentsFromSchema(schema);
    debriefs.value = debriefsFromSchema(schema);
    assignments.value = opAssignmentsFromSchema(schema);
    resources.value = resourceAssignmentsFromSchema(schema);
}

let listReload: Promise<void> | null = null;
async function reloadLists(): Promise<void> {
    const mission = activeMission.value;
    if (listReload) return listReload;
    if (!mission?.mgmt) return;
    listReload = (async () => {
        try {
            await loadLists(mission);
        } catch {
            // Background refresh: the next change or a manual refresh retries.
        } finally {
            listReload = null;
        }
    })();
    await listReload;
}

useIncidentChanges((changes) => {
    if (touchesPrefixes(changes.map((c) => c.key), OP_LIST_PREFIXES)) void reloadLists();
});

async function refreshSubscribers(): Promise<void> {
    const op = currentOp.value;
    if (!op) return;
    loadingSubscribers.value = true;
    try {
        subscribers.value = await gateway.listSubscribers(op);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        loadingSubscribers.value = false;
    }
}

/** Create the next OP on management channels only (hidden from the field). */
/**
 * Incident Core Events (ADR-004) for an OP step. Never fails the step: the
 * OP is already done, so a problem comes back as a note for the notice.
 */
async function opEventNote(
    mission: ActiveMission,
    op: OpPeriodRegistryEntry,
    steps: { attach?: boolean; start?: boolean; end?: boolean },
): Promise<string> {
    const notes: string[] = [];
    try {
        if (steps.attach && await attachOpToIncidentEvent(mission, op)) notes.push('Added to the incident event.');
        if (steps.start && mission.mgmt) {
            const event = await startFieldEvent(mission, op, await missionChannels(mission.mgmt.guid));
            if (event) notes.push(`Field event "${event.name}" created.`);
        }
        if (steps.end && await endFieldEvent(op)) notes.push('Field event ended.');
    } catch (err) {
        notes.push(`Event not updated: ${err instanceof Error ? err.message : String(err)}`);
    }
    return notes.length ? ` ${notes.join(' ')}` : '';
}

async function onPlanOp(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        if (!missionTemplates.value.length) await loadMissionTemplates();
        const keywords = opCreateKeywords();
        const managementChannels = await missionChannels(mission.mgmt.guid);
        const entry = await planOperationalPeriod(
            { registry: createRegistryStore(mission), gateway },
            {
                incidentName: mission.name,
                managementChannels,
                channels: opChannels.value,
                keywords: keywords.length ? keywords : undefined,
            },
        );
        await ensureOpOverlay(entry);
        workingOpGuid.value = entry.guid;
        const eventNote = await opEventNote(mission, entry, { attach: true });
        notice.value = `Planning ${entry.name} on ${entry.channels.join(', ')} only. `
            + `Field users will see it when you start it.${eventNote}`;
        await refresh();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

/** Start a planning OP: open it to the field. The current OP stays open. */
async function onActivateOp(op: OpPeriodRegistryEntry): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const entry = await activateOperationalPeriod({ registry: createRegistryStore(mission), gateway }, op);
        // The started OP becomes the working mission: new markers, clues and logs land there.
        await makeMapActive(entry.guid, entry.name);
        let ippNote = '';
        try {
            const ippUid = await publishIppToOp(mission, entry);
            ippNote = ippUid ? ' IPP published.' : ' No IPP set yet — publish it from Search Area, then reopen this pane.';
        } catch (ippErr) {
            ippNote = ` IPP publish failed: ${ippErr instanceof Error ? ippErr.message : String(ippErr)}`;
        }
        const eventNote = await opEventNote(mission, entry, { attach: true, start: true });
        confirmOp.value = null;
        workingOpGuid.value = entry.guid;
        notice.value = `Started ${entry.name}: field channels ${entry.channels.join(', ')}.${ippNote}${eventNote}`;
        await refresh();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

async function onCloseOp(op: OpPeriodRegistryEntry): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        // Record the org chart in this OP's IAP before it stops following the chart (#85).
        let iapNote = ' IAP names saved from the Personnel chart.';
        try {
            await snapshotIapPlanAtClose(mission, op, registry.value);
        } catch (err) {
            iapNote = ` Could not save the IAP's names from the Personnel chart: ${err instanceof Error ? err.message : String(err)}`;
        }
        let retain = await missionChannels(mission.mgmt.guid);
        if (!retain.length) retain = op.channels.length ? [op.channels[0]] : [];
        const closed = await closeOperationalPeriod(
            { registry: createRegistryStore(mission), gateway },
            op,
            { retainChannels: retain },
        );
        const eventNote = await opEventNote(mission, op, { end: true });
        notice.value = `Closed ${closed.name}; field channels removed.${eventNote}${iapNote}`;
        confirmOp.value = null;
        if (workingOpGuid.value === op.guid) workingOpGuid.value = null;
        await refresh();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

const mapStore = useMapStore();

/**
 * Make a mission the MAP's active mission — where drawn markers, clues, and
 * logs go by default. Distinct from the plugin's incident selection.
 */
async function makeMapActive(guid: string, label: string): Promise<void> {
    try {
        const sub = await mapStore.loadMission(guid);
        if (sub) {
            await mapStore.makeActiveMission(sub);
            notice.value = `${label} is now the active mission — new markers and logs go there.`;
        }
    } catch (err) {
        error.value = `Could not activate ${label}: ${err instanceof Error ? err.message : String(err)}`;
    }
}

/** Incident category (search / wildland-fire / disaster) from mission keywords. */
async function incidentCategory(): Promise<string> {
    const mission = activeMission.value;
    if (!mission) return 'search';
    if (mission.incidentType) return mission.incidentType;
    try {
        const sub = await loadSubscription(mission.guid, {
            missiontoken: mission.missionToken || undefined,
            reload: false,
        });
        return parseIncidentTypeFromRecord(sub) || 'search';
    } catch {
        return 'search';
    }
}

/** Open the editable IAP builder for this operational period. */
const iapOp = ref<OpPeriodRegistryEntry | null>(null);
const iapCategory = ref('search');

async function onGenerateIap(op: OpPeriodRegistryEntry): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    error.value = ''; notice.value = '';
    iapCategory.value = await incidentCategory();
    iapOp.value = op;
    rememberOpenIap(mission.guid, op.guid);
}

/**
 * Remember which IAP is open (this browser tab only), so it comes back open
 * after "Reload" on the updated-by-another-manager banner, or when returning
 * to this screen.
 */
function openIapKey(missionGuid: string): string {
    return `incident-manager:open-iap:${missionGuid}`;
}

function rememberOpenIap(missionGuid: string, opGuid: string | null): void {
    try {
        if (opGuid) sessionStorage.setItem(openIapKey(missionGuid), opGuid);
        else sessionStorage.removeItem(openIapKey(missionGuid));
    } catch {
        // Private mode / storage blocked: the IAP just won't reopen by itself.
    }
}

function closeIap(): void {
    iapOp.value = null;
    const mission = activeMission.value;
    if (mission) rememberOpenIap(mission.guid, null);
}

async function reopenRememberedIap(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt || iapOp.value) return;
    let opGuid: string | null = null;
    try {
        opGuid = sessionStorage.getItem(openIapKey(mission.guid));
    } catch {
        return;
    }
    const op = opGuid ? registry.value.find((e) => e.guid === opGuid) : undefined;
    if (op) await onGenerateIap(op);
}

/** Make sure the OP mission renders as a map overlay on this device. */
async function ensureOpOverlay(op: OpPeriodRegistryEntry): Promise<void> {
    try {
        if (OverlayManager.loadedByMode('mission', op.guid)) return;
        await OverlayManager.createLoaded({
            name: op.name,
            url: `/mission/${encodeURIComponent(op.guid)}`,
            type: 'geojson',
            mode: 'mission',
            mode_id: op.guid,
            token: op.ownerToken,
        });
    } catch (err) {
        console.warn('Failed to attach OP overlay', op.name, err);
    }
}

/** Re-publish the incident IPP into the current OP (idempotent — same uid). */
async function onPublishIpp(): Promise<void> {
    const mission = activeMission.value;
    const op = currentOp.value;
    if (!mission?.mgmt || !op) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const uid = await publishIppToOp(mission, op);
        notice.value = uid
            ? `Published IPP to ${op.name}.`
            : 'No IPP found on the incident map — set it in Search Area first.';
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

async function onPublishAssignments(): Promise<void> {
    const mission = activeMission.value;
    const op = currentOp.value;
    if (!mission?.mgmt || !op) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    let published = 0;
    try {
        const deps = {
            // Pass the registry so a target drawn on an OP sync (common on
            // non-search incidents) is still resolvable.
            geometry: createSegmentGeometrySource(mission, registry.value),
            publisher: createOpFeaturePublisher(),
            assignments: createAssignmentStore(mission),
        };
        // Each row has its own team and details, so publish row by row.
        for (const row of readyAssignRows.value) {
            if (row.segmentUid === NO_MAP) {
                // Nothing to put on the map: the details name the work (#35).
                await addTaskAssignment(deps, op, {
                    kind: row.kind === 'search' ? 'other' : row.kind,
                    label: row.details,
                    team: row.team,
                });
            } else {
                await publishAssignments(deps, op, {
                    segmentUids: [row.segmentUid],
                    team: row.team,
                    notes: row.details,
                    // Non-search incidents stay untyped, as before #35.
                    ...(isSearchIncident.value ? { kind: row.kind } : {}),
                });
            }
            published++;
            assignRows.value = assignRows.value.filter((r) => r.key !== row.key);
        }
        notice.value = `Published ${published} assignment${published === 1 ? '' : 's'} to ${op.name}.`;
    } catch (err) {
        error.value = (published ? `Published ${published}, then: ` : '')
            + (err instanceof Error ? err.message : String(err));
    } finally {
        if (!assignRows.value.length) assignRows.value = [blankAssignRow()];
        try {
            assignments.value = await createAssignmentStore(mission).load();
        } catch {
            // The list refreshes on the next load.
        }
        busy.value = false;
    }
}

async function onCheckIn(sub: { clientUid: string; username: string }): Promise<void> {
    const op = currentOp.value;
    if (!op) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        await checkInSubscriber(gateway, op, sub);
        notice.value = `Checked in ${sub.username}.`;
        await refreshSubscribers();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

// ── Influence of Clue (ISM 8.17/8.18) ──────────────────────────────────
const CLUE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
/** ISM Table 8.17 — anchor letters have text; B/D/F/H are in-between. */
const CLUE_SCALE: Record<string, string> = {
    A: 'Clue strongly suggests subject is in this segment',
    C: 'Clue suggests subject is in this segment',
    E: 'Clue suggests nothing about the subject being in or out of this segment',
    G: 'Clue suggests subject is not in this segment',
    I: 'Clue strongly suggests subject is not in this segment',
};
const clueFormOpen = ref(false);
const clueForm = reactive({
    description: '',
    authIndex: 0,
    xref: '',
    opNumber: 1,
    letters: { ROW: 'E' } as Record<string, string>,
});
const cluePointOptions = ref<{ uid: string; callsign: string }[]>([]);

/** R.O.W. first, then segments in ascending (numeric-aware) label order. */
const clueLetterRows = computed(() => [
    { key: 'ROW', label: 'R.O.W.' },
    ...segmentUids.value
        .map((uid) => ({ key: uid, label: segmentLabel(uid) }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
]);

function clueLetterHint(letter: string): string {
    if (letter === 'A') return 'Clue strongly suggests subject IS in this segment';
    if (letter === 'C') return 'Clue suggests subject is in this segment';
    if (letter === 'E') return 'Clue says nothing about this segment';
    if (letter === 'G') return 'Clue suggests subject is NOT in this segment';
    if (letter === 'I') return 'Clue strongly suggests subject is NOT in this segment';
    return `Between ${String.fromCharCode(letter.charCodeAt(0) - 1)} and ${String.fromCharCode(letter.charCodeAt(0) + 1)}`;
}

function openClueForm(): void {
    const op = currentOp.value;
    if (!op) return;
    clueForm.description = '';
    clueForm.authIndex = 0;
    clueForm.xref = '';
    clueForm.opNumber = op.opNumber;
    clueForm.letters = { ROW: 'E' };
    for (const uid of segmentUids.value) clueForm.letters[uid] = 'E';
    clueFormOpen.value = true;
    void loadCluePoints();
}

/** Point markers in the current OP sync — likely field-reported clues. */
async function loadCluePoints(): Promise<void> {
    const op = currentOp.value;
    if (!op) return;
    try {
        const sub = await loadSubscription(op.guid, {
            missiontoken: op.ownerToken || undefined,
            reload: false,
        });
        const feats = await sub.feature.list({ refresh: true }) as unknown as {
            id?: string | number;
            properties?: { callsign?: string };
            geometry?: { type?: string };
        }[];
        cluePointOptions.value = feats
            .filter((f) => f.geometry?.type === 'Point' && f.properties?.callsign)
            .map((f) => ({ uid: String(f.id ?? ''), callsign: f.properties!.callsign! }));
    } catch {
        cluePointOptions.value = [];
    }
}

function onCluePointPick(event: Event): void {
    const callsign = (event.target as HTMLSelectElement).value;
    if (callsign) clueForm.description = callsign;
}

async function onAcceptClue(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt || !clueForm.description.trim()) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const auth = CLUE_AUTHENTICITY_OPTIONS[clueForm.authIndex];
        await addClueToMission(mission, {
            opNumber: clueForm.opNumber,
            description: clueForm.description.trim(),
            authenticity: auth.alpha,
            authenticityLabel: auth.label,
            letters: { ...clueForm.letters },
            xref: clueForm.xref.trim() || undefined,
        }, Object.fromEntries(segmentUids.value.map((uid) => [uid, segmentLabel(uid)])));
        notice.value = `Clue influence recorded: "${clueForm.description.trim()}" (${auth.label}). CASIE POAs updated.`;
        clueFormOpen.value = false;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

// ── Incomplete-segment split prompt (ISM) ──────────────────────────────
const splitPrompt = ref<{ label: string; completedPct: number } | null>(null);
/** debriefKey of the record the form is correcting, or null when recording new. */
const editingKey = ref<string | null>(null);
/** Same resource already debriefed this segment this OP - Replace or add? */
const duplicatePrompt = ref<{ key: string; existing: DebriefRecord } | null>(null);
/** debriefKey of the row showing its inline delete confirmation. */
const deletingKey = ref<string | null>(null);
const splitRetainedPct = ref('');
const splitNewName = ref('');

interface RemainderCandidate {
    uid: string;
    callsign: string;
    source: string;
    sourceGuid: string;
    sourceToken?: string;
    onMgmt: boolean;
    geometry: unknown;
    areaSqMi?: number;
    style?: { stroke?: string; fill?: string };
}

/**
 * Next segment name in numeric sequence: highest integer callsign + 1,
 * zero-padded to the prevailing width (e.g. segments 01–04 → "05").
 */
function nextSegmentName(): string {
    let max = 0;
    let width = 2;
    for (const uid of Object.keys(segments.value)) {
        const callsign = (segments.value[uid]?.callsign ?? '').trim();
        const match = /^(\d+)$/.exec(callsign);
        if (!match) continue;
        const n = Number(match[1]);
        if (n > max) {
            max = n;
            width = match[1].length;
        }
    }
    return String(max + 1).padStart(width, '0');
}

async function flyToCandidate(uid: string): Promise<void> {
    const found = await flyToFeature(uid);
    if (!found) error.value = 'Polygon is not rendered on your map — check its mission overlay is loaded.';
}
const remainderCandidates = ref<RemainderCandidate[]>([]);
const selectedRemainderUid = ref('');
const loadingRemainder = ref(false);

function polyRing(geometry: unknown): [number, number][] | null {
    const geom = geometry as { type?: string; coordinates?: unknown };
    const coords = geom?.type === 'Polygon' ? geom.coordinates
        : geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates)
            ? (geom.coordinates as unknown[])[0]
            : null;
    if (!Array.isArray(coords) || !Array.isArray(coords[0])) return null;
    const ring: [number, number][] = [];
    for (const point of coords[0] as unknown[]) {
        if (!Array.isArray(point) || point.length < 2) return null;
        ring.push([Number(point[0]), Number(point[1])]);
    }
    return ring.length >= 4 ? ring : null;
}

function polyCentroid(ring: [number, number][]): [number, number] {
    let lon = 0; let lat = 0;
    for (const [x, y] of ring) { lon += x; lat += y; }
    return [lon / ring.length, lat / ring.length];
}

/** Unregistered polygons from the common map, MGMT sync, and current OP sync. */
async function loadRemainderCandidates(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    loadingRemainder.value = true;
    try {
        const registered = new Set(segmentUids.value);
        const sources: { label: string; guid: string; token?: string; onMgmt: boolean }[] = [
            { label: 'common map', guid: mission.guid, token: mission.missionToken, onMgmt: false },
            { label: 'MGMT', guid: mission.mgmt.guid, token: mission.mgmt.missionToken, onMgmt: true },
        ];
        if (currentOp.value) {
            sources.push({
                label: currentOp.value.name,
                guid: currentOp.value.guid,
                token: currentOp.value.ownerToken,
                onMgmt: false,
            });
        }
        const found: RemainderCandidate[] = [];
        const seen = new Set<string>();
        for (const source of sources) {
            try {
                const sub = await loadSubscription(source.guid, {
                    missiontoken: source.token || undefined,
                    reload: false,
                });
                const feats = await sub.feature.list({ refresh: true }) as unknown as {
                    id?: string | number;
                    properties?: { callsign?: string; stroke?: string; fill?: string };
                    geometry?: { type?: string };
                }[];
                for (const f of feats) {
                    const uid = String(f.id ?? '');
                    const type = f.geometry?.type;
                    if (!uid || seen.has(uid) || registered.has(uid)) continue;
                    if (type !== 'Polygon' && type !== 'MultiPolygon') continue;
                    seen.add(uid);
                    found.push({
                        uid,
                        callsign: f.properties?.callsign || uid,
                        source: source.label,
                        sourceGuid: source.guid,
                        sourceToken: source.token,
                        onMgmt: source.onMgmt,
                        geometry: f.geometry,
                        areaSqMi: areaSqMi(f.geometry),
                        style: { stroke: f.properties?.stroke, fill: f.properties?.fill },
                    });
                }
            } catch { /* source unreachable — skip */ }
        }
        remainderCandidates.value = found;
    } finally {
        loadingRemainder.value = false;
    }
}

// Selecting a drawn polygon adopts its callsign as the new segment name.
watch(selectedRemainderUid, (uid) => {
    const candidate = remainderCandidates.value.find((c) => c.uid === uid);
    if (candidate) splitNewName.value = candidate.callsign;
});

/**
 * Resolve the remainder segment identity: when a drawn polygon is selected it
 * is moved to the MGMT sync (segments' home) and its uid is used; otherwise a
 * fresh uid registers a polygon-less segment.
 */
async function resolveRemainder(): Promise<{ uid: string; callsign: string }> {
    const mission = activeMission.value!;
    const callsign = splitNewName.value.trim();
    const candidate = remainderCandidates.value.find((c) => c.uid === selectedRemainderUid.value);
    if (!candidate) return { uid: globalThis.crypto.randomUUID(), callsign };
    if (candidate.onMgmt) return { uid: candidate.uid, callsign };

    const ring = polyRing(candidate.geometry);
    if (!ring) return { uid: globalThis.crypto.randomUUID(), callsign };
    const planning = schemaMission(mission);
    const newUid = await pushPolygonToMission({
        missionGuid: planning.guid,
        missionToken: planning.missionToken,
        callsign,
        ring,
        center: polyCentroid(ring),
        style: candidate.style,
    });
    try {
        await deletePolygonFromMission({
            missionGuid: candidate.sourceGuid,
            uid: candidate.uid,
            missiontoken: candidate.sourceToken || undefined,
        });
    } catch { /* stale source copy is cosmetic */ }
    return { uid: newUid, callsign };
}

const splitRemainderPct = computed(() => {
    const retained = Number(splitRetainedPct.value);
    return Number.isFinite(retained) ? Math.round((100 - retained) * 100) / 100 : '—';
});
const splitInputsValid = computed(() => {
    const retained = Number(splitRetainedPct.value);
    return Number.isFinite(retained) && retained > 0 && retained < 100
        && splitNewName.value.trim().length > 0;
});

function buildDebriefRecord(): DebriefRecord {
    const record: DebriefRecord = {
        opNumber: debriefForm.opNumber,
        segmentUid: debriefForm.segmentUid,
        // Snapshot the label: non-search targets have no registry, so the CoT
        // can be renamed or deleted and the case file must still read.
        label: segmentLabel(debriefForm.segmentUid),
    };
    // POD is search-only — left absent rather than 0 so a reader can tell
    // "not applicable" from "searched and found nothing".
    if (isSearchIncident.value) record.pod = Number(debriefForm.pod);
    const coveragePct = debriefForm.coverage.trim();
    if (coveragePct) record.coverage = Number(coveragePct) / 100;
    if (debriefForm.resource.trim()) record.resource = debriefForm.resource.trim();
    if (debriefForm.notes.trim()) record.notes = debriefForm.notes.trim();
    if (debriefForm.assignmentId) record.assignmentId = debriefForm.assignmentId;
    // The ICS 204A is a search debriefing form; other incident types have none.
    const ics204a = isSearchIncident.value ? ics204aFromForm() : null;
    if (ics204a) record.ics204a = ics204a;
    return record;
}

function resetDebriefForm(): void {
    debriefForm.pod = '';
    debriefForm.coverage = '';
    debriefForm.notes = '';
    debriefForm.assignmentId = '';
    setIcs204aForm(undefined);
    ics204aOpen.value = false;
    resetPicker();
    editingKey.value = null;
    duplicatePrompt.value = null;
}

async function saveDebriefRecord(record: DebriefRecord, note: string): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    await recordDebrief(createDebriefStore(mission), record);
    notice.value = note;
    resetDebriefForm();
    debriefs.value = await createDebriefStore(mission).load();
}

/** Overwrite an existing debrief (Replace from the duplicate prompt, or Edit). */
async function saveCorrection(key: string): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const store = createDebriefStore(mission);
        const saved = await correctDebrief(store, key, buildDebriefRecord());
        notice.value = saved.pod !== undefined
            ? `Corrected ${segmentLabel(saved.segmentUid)}: POD ${saved.pod}%.`
            : `Corrected the completed assignment for ${segmentLabel(saved.segmentUid)}.`;
        resetDebriefForm();
        debriefs.value = await store.load();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

function startEdit(record: DebriefRecord): void {
    splitPrompt.value = null;
    duplicatePrompt.value = null;
    deletingKey.value = null;
    editingKey.value = debriefKey(record);
    debriefForm.opNumber = record.opNumber;
    debriefForm.segmentUid = record.segmentUid;
    debriefForm.pod = record.pod !== undefined ? String(record.pod) : '';
    debriefForm.coverage = record.coverage !== undefined ? String(Math.round(record.coverage * 100)) : '';
    debriefForm.resource = record.resource ?? '';
    debriefForm.notes = record.notes ?? '';
    debriefForm.assignmentId = record.assignmentId ?? '';
    setIcs204aForm(record.ics204a);
    ics204aOpen.value = Boolean(record.ics204a);
    goToDebriefForm();
}

function cancelEdit(): void {
    resetDebriefForm();
}

async function onDuplicateReplace(): Promise<void> {
    if (!duplicatePrompt.value) return;
    // A correction keeps the record's segment - no ISM split, coverage as entered.
    await saveCorrection(duplicatePrompt.value.key);
}

async function onDuplicateAddAnother(): Promise<void> {
    duplicatePrompt.value = null;
    await onRecordDebrief({ skipDuplicateCheck: true });
}

async function onDeleteDebrief(record: DebriefRecord): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const key = debriefKey(record);
        const store = createDebriefStore(mission);
        await deleteDebrief(store, key);
        if (editingKey.value === key) resetDebriefForm();
        if (trackPanel.value?.key === key) trackPanel.value = null;
        deletingKey.value = null;
        notice.value = `Deleted the completed assignment for ${record.label || segmentLabel(record.segmentUid)}.`;
        debriefs.value = await store.load();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

async function onRecordDebrief(opts: { skipDuplicateCheck?: boolean } = {}): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;

    if (editingKey.value) {
        await saveCorrection(editingKey.value);
        return;
    }

    // Same resource already debriefed on this segment this OP? Read fresh, so
    // an entry made a moment ago in another window is caught too.
    if (!opts.skipDuplicateCheck && debriefForm.resource.trim()) {
        busy.value = true;
        error.value = ''; notice.value = '';
        try {
            const candidate = buildDebriefRecord();
            const existing = await findSameResourceDebrief(createDebriefStore(mission), candidate);
            if (existing) {
                splitPrompt.value = null;
                duplicatePrompt.value = { key: debriefKey(existing), existing };
                return;
            }
        } catch (err) {
            error.value = err instanceof Error ? err.message : String(err);
            return;
        } finally {
            busy.value = false;
        }
    }

    // Incomplete segment → ISM split prompt before recording. Search only:
    // splitting redistributes POA between parent and remainder, which is a
    // CASIE concept with no meaning on a fire or a disaster.
    const coveragePct = Number(debriefForm.coverage.trim() || '100');
    if (isSearchIncident.value
        && Number.isFinite(coveragePct) && coveragePct > 0 && coveragePct < 100) {
        const label = segmentLabel(debriefForm.segmentUid);
        splitRetainedPct.value = String(coveragePct);
        splitNewName.value = nextSegmentName();
        selectedRemainderUid.value = '';
        splitPrompt.value = { label, completedPct: coveragePct };
        void loadRemainderCandidates();
        return;
    }

    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const record = buildDebriefRecord();
        await saveDebriefRecord(record, record.pod !== undefined
            ? `Recorded POD ${record.pod}% for ${segmentLabel(record.segmentUid)}.`
            : `Recorded completed assignment for ${segmentLabel(record.segmentUid)}.`);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

/** Split: parent keeps retained POA + gets the POD at full coverage; remainder becomes a new segment. */
async function onSplitYes(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt || !splitPrompt.value) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const parentUid = debriefForm.segmentUid;
        const parentLabel = segmentLabel(parentUid);
        const remainder = await resolveRemainder();
        const newName = remainder.callsign;
        await carveSegmentRemainder(mission, parentUid, Number(splitRetainedPct.value) / 100, remainder);
        const record = buildDebriefRecord();
        delete record.coverage; // reduced segment was fully searched
        await saveDebriefRecord(
            record,
            `Split ${parentLabel} (${splitRetainedPct.value}% POA retained, remainder → ${newName}) and recorded POD ${record.pod}%.`,
        );
        splitPrompt.value = null;
        await refresh();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

/** No split: record with partial coverage as entered (POD scaled by coverage). */
async function onSplitNo(): Promise<void> {
    if (!splitPrompt.value) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const record = buildDebriefRecord();
        await saveDebriefRecord(
            record,
            `Recorded POD ${record.pod}% over ${splitPrompt.value.completedPct}% of ${segmentLabel(record.segmentUid)}.`,
        );
        splitPrompt.value = null;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

// ── GPS track logs ──────────────────────────────────────────────────────────
// A track log is the breadcrumb trail behind a reported POD, so it hangs off
// the completed assignment rather than floating on the map. Uploaded GPX/KML
// is converted to GeoJSON and stored as a mission file on the OP DataSync
// (CloudTAK cannot overlay GPX). Thinned LineString CoTs are filed into the
// OP sync's "Track Logs" folder so the field sees coverage and the tracks
// travel with that OP's mission archive.

const trackPublisher = createTrackLogPublisher();
const trackContents = createTrackContentsUploader();
const trackPanel = ref<{
    key: string;
    label: string;
    record: DebriefRecord;
    op: OpPeriodRegistryEntry | undefined;
} | null>(null);
const trackCandidates = ref<TrackCandidate[]>([]);
const loadingTracks = ref(false);
const trackBusy = ref(false);
/**
 * A single-track file waiting on a name. Files with several tracks skip this
 * and auto-name each one — naming five lines in a row is worse than the
 * generic names it would fix.
 */
const pendingTrack = ref<{
    track: ParsedTrack;
    source: string;
    sourceName: string;
    lengthMi: number;
    callsign: string;
} | null>(null);

/** Exposed to the template — records have no id, so identity is derived. */
function debriefKeyOf(record: DebriefRecord): string {
    return debriefKey(record);
}

function toggleTrackPanel(record: DebriefRecord): void {
    const key = debriefKey(record);
    if (trackPanel.value?.key === key) {
        trackPanel.value = null;
        return;
    }
    trackCandidates.value = [];
    pendingTrack.value = null;
    trackPanel.value = {
        key,
        label: `OP${record.opNumber} · ${segmentLabel(record.segmentUid)}`
            + (record.resource ? ` · ${record.resource}` : ''),
        record,
        op: registry.value.find((o) => o.opNumber === record.opNumber),
    };
    void loadTrackCandidates();
}

async function loadTrackCandidates(): Promise<void> {
    const mission = activeMission.value;
    const panel = trackPanel.value;
    if (!mission || !panel?.op) return;
    loadingTracks.value = true;
    try {
        trackCandidates.value = await listTrackCandidates(mission, panel.op, debriefs.value);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        loadingTracks.value = false;
    }
}

/**
 * Attach one or more parsed tracks to the panel's record, then reload the
 * debrief list so the new references render. Each track is published and
 * recorded in turn — a partial success leaves the earlier tracks attached,
 * which is better than rolling back CoTs that already reached the field.
 */
async function attachTracks(
    tracks: { track: ParsedTrack; existingUid?: string; callsign?: string }[],
    source: string,
): Promise<void> {
    const mission = activeMission.value;
    const panel = trackPanel.value;
    if (!mission || !panel?.op) return;

    trackBusy.value = true;
    error.value = ''; notice.value = '';
    try {
        const deps = {
            gateway,
            publisher: trackPublisher,
            debriefs: createDebriefStore(mission),
        };
        // Re-read the record: the panel captured it when it opened, and
        // attaching a second track must build on the first, not replace it.
        let record = panel.record;
        const fresh = (await deps.debriefs.load()).find((r) => debriefKey(r) === panel.key);
        if (fresh) record = fresh;

        let attached = 0;
        for (const [index, entry] of tracks.entries()) {
            const trackRef = await attachTrackLog(deps, panel.op, record, {
                track: entry.track,
                source,
                segmentLabel: segmentLabel(record.segmentUid),
                callsign: entry.callsign,
                existingUid: entry.existingUid,
                index: index + 1,
                total: tracks.length,
            });
            record = { ...record, tracks: [...(record.tracks ?? []), trackRef] };
            attached += 1;
        }

        await refresh();
        trackCandidates.value = [];
        void loadTrackCandidates();
        notice.value = `Attached ${attached} track${attached === 1 ? '' : 's'} to ${panel.label}.`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        trackBusy.value = false;
    }
}

/**
 * Convert an uploaded GPS file to GeoJSON, store it on the OP DataSync, then
 * publish each line as a CoT into Track Logs.
 */
async function attachFileTracks(
    tracks: { track: ParsedTrack; callsign?: string }[],
    source: string,
): Promise<void> {
    const mission = activeMission.value;
    const panel = trackPanel.value;
    if (!mission || !panel?.op) return;

    trackBusy.value = true;
    error.value = ''; notice.value = '';
    try {
        const debriefStore = createDebriefStore(mission);
        let record = panel.record;
        const fresh = (await debriefStore.load()).find((r) => debriefKey(r) === panel.key);
        if (fresh) record = fresh;

        const refs = await attachTrackFile({
            gateway,
            publisher: trackPublisher,
            debriefs: debriefStore,
            contents: trackContents,
        }, panel.op, record, {
            tracks,
            source,
            segmentLabel: segmentLabel(record.segmentUid),
        });

        await refresh();
        trackCandidates.value = [];
        void loadTrackCandidates();
        notice.value = `Attached ${refs.length} track${refs.length === 1 ? '' : 's'} to ${panel.label}.`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        trackBusy.value = false;
    }
}

/**
 * Parse the chosen file. A file holding exactly ONE track pauses for a name —
 * handheld GPS units export generic names ("Track 001", "ACTIVE LOG 003"), and
 * an assignment commonly has several tracks (one per unit carried) that have to
 * be told apart on the map. Multi-track files attach straight through with
 * derived names; naming each of five lines is worse than the problem.
 */
async function onTrackFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const panel = trackPanel.value;
    if (!file || !panel?.op) return;
    pendingTrack.value = null;
    error.value = '';
    try {
        const parsed = await readTrackFile(file);
        if (parsed.length === 1) {
            const track = parsed[0];
            const record = debriefs.value.find((r) => debriefKey(r) === panel.key) ?? panel.record;
            pendingTrack.value = {
                track,
                source: file.name,
                sourceName: track.name,
                lengthMi: Math.round(trackLengthMiles(track.coords) * 100) / 100,
                // Seed with what we would have published anyway, then let it
                // be rewritten however the manager wants.
                callsign: trackLogCallsign({
                    opNumber: panel.op.opNumber,
                    segmentLabel: segmentLabel(record.segmentUid),
                    resource: record.resource,
                    sourceName: track.name,
                }),
            };
            return;
        }
        await attachFileTracks(parsed.map((track) => ({ track })), file.name);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        // Clear so re-selecting the same file fires `change` again.
        input.value = '';
    }
}

async function onConfirmPendingTrack(): Promise<void> {
    const pending = pendingTrack.value;
    if (!pending || !pending.callsign.trim()) return;
    await attachFileTracks(
        [{ track: pending.track, callsign: pending.callsign }],
        pending.source,
    );
    pendingTrack.value = null;
}

async function onAttachCandidate(candidate: TrackCandidate): Promise<void> {
    await attachTracks([candidateToTrack(candidate)], 'map');
}

async function onDetachTrack(record: DebriefRecord, uid: string): Promise<void> {
    const mission = activeMission.value;
    if (!mission) return;
    trackBusy.value = true;
    error.value = ''; notice.value = '';
    try {
        await detachTrackLog(createDebriefStore(mission), record, uid);
        await refresh();
        if (trackPanel.value) void loadTrackCandidates();
        notice.value = 'Track detached. The line is still in the OP sync\'s Track Logs folder.';
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        trackBusy.value = false;
    }
}

onMounted(refresh);

// Kept alive after typing (#54), this screen is not rebuilt on return: reload
// the lists (a resource may have just been added) and take any hand-off (#71).
let wasAway = false;
onDeactivated(() => { wasAway = true; });
onActivated(() => {
    if (!wasAway) return;
    wasAway = false;
    void resume();
});

async function resume(): Promise<void> {
    const before = currentOp.value?.guid;
    // Fill from the lists already on screen so there is no wait, then reload.
    let debriefTaken = applyHandOffs();
    await reloadLists();
    // Anything the old lists could not satisfy.
    debriefTaken = applyHandOffs() || debriefTaken;
    dropHandOffs();
    const op = currentOp.value;
    if (op && op.guid !== before) {
        // Not over a debrief just handed off: it chose its own OP.
        if (!debriefTaken) debriefForm.opNumber = (activeOp.value ?? op).opNumber;
        await ensureOpOverlay(op);
        await refreshSubscribers();
    }
}

/** Over to Resources & Assignments with this screen's OP selected (#71). */
function goToResources(): void {
    if (!currentOp.value) return;
    pendingResourcesOp.value = currentOp.value.opNumber;
    selectKeyGuarded('resources');
}
watch(() => activeMission.value?.guid, refresh);
</script>
