<template>
    <div>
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

        <div
            v-if='loading'
            class='text-muted small'
        >
            Loading IAP…
        </div>

        <template v-else-if='plan'>
            <div class='d-flex flex-wrap align-items-center gap-2 mb-3'>
                <h4 class='mb-0'>
                    IAP — OP{{ plan.opNumber }}
                </h4>
                <span class='text-muted small'>{{ formsLabel }}</span>
                <label class='form-check mb-0 ms-2'>
                    <input
                        v-model='plan.includeForms.ics207'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label small'>207</span>
                </label>
                <label class='form-check mb-0'>
                    <input
                        v-model='plan.includeForms.ics209'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label small'>209</span>
                </label>
                <label
                    class='form-check mb-0'
                    title='A map page after each ICS 204: the segment centred, with the segments touching it'
                >
                    <input
                        v-model='includeMaps'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label small'>204 maps</span>
                </label>
                <label
                    class='form-check mb-0'
                    title='Leave the boxes as fillable form fields, so the PDF can be corrected in any PDF reader. Untick for a locked PDF that prints the same everywhere.'
                >
                    <input
                        v-model='editableFields'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label small'>Editable fields</span>
                </label>
                <div class='ms-auto d-flex gap-2'>
                    <button
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='busy'
                        @click='onReprefill'
                    >
                        Re-pull from incident
                    </button>
                    <button
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='busy'
                        title='Fill empty parts of this IAP from a template file or the template library'
                        @click='onOpenImport'
                    >
                        Import template
                    </button>
                    <button
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='busy'
                        title='Save the standing parts of this IAP (objectives, comms, medical, safety) as a template file'
                        @click='onSaveTemplate'
                    >
                        Save as template
                    </button>
                    <button
                        v-if='libraryCanAdd'
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='busy'
                        title='Add this IAP as a template in a shared template library'
                        @click='onOpenSaveToLibrary'
                    >
                        Save to library
                    </button>
                    <input
                        ref='templateInput'
                        type='file'
                        accept='.json,application/json'
                        class='d-none'
                        @change='onTemplateChosen'
                    >
                    <button
                        class='btn btn-sm'
                        :class='dataSyncBtn("mgmt")'
                        :disabled='busy'
                        @click='onSave'
                    >
                        {{ busy ? 'Saving…' : 'Save to MGMT DataSync' }}
                    </button>
                    <button
                        class='btn btn-success btn-sm'
                        :disabled='busy'
                        @click='onGenerate'
                    >
                        {{ progress || 'Generate PDF' }}
                    </button>
                    <button
                        class='btn btn-link btn-sm'
                        @click='emit("close")'
                    >
                        Close
                    </button>
                </div>
            </div>

            <div
                v-if='saveToLibraryOpen'
                class='border rounded p-2 mb-3 small'
            >
                <div class='fw-bold mb-1'>
                    Save to a template library
                </div>
                <label class='form-label mb-1'>Library</label>
                <select
                    v-model='saveTargetGuid'
                    class='form-select form-select-sm mb-2'
                    aria-label='Template library to save to'
                >
                    <option
                        v-for='l in editableLibraries'
                        :key='l.library.guid'
                        :value='l.library.guid'
                    >
                        {{ libraryLabel(l.library) }}
                    </option>
                </select>
                <label class='form-label mb-1'>Template name</label>
                <input
                    v-model='saveTemplateName'
                    type='text'
                    class='form-control form-control-sm mb-2'
                    aria-label='Template name'
                >
                <div
                    v-if='saveTargetHasName'
                    class='text-warning mb-2'
                >
                    That library already has a template of this name; saving replaces it.
                </div>
                <button
                    class='btn btn-primary btn-sm me-2'
                    :disabled='busy || !saveTargetGuid || !saveTemplateName.trim()'
                    @click='onSaveToLibrary'
                >
                    {{ busy ? 'Saving…' : 'Save' }}
                </button>
                <button
                    class='btn btn-link btn-sm'
                    @click='saveToLibraryOpen = false'
                >
                    Cancel
                </button>
            </div>

            <div
                v-if='importOpen && !pendingTemplate'
                class='border rounded p-2 mb-3 small'
            >
                <div class='fw-bold mb-1'>
                    Import a template
                </div>
                <button
                    class='btn btn-outline-secondary btn-sm mb-2'
                    @click='templateInput?.click()'
                >
                    Choose a file…
                </button>
                <div v-if='libraryLoading'>
                    <span class='spinner-border spinner-border-sm me-1' />
                    Looking in the template libraries…
                </div>
                <template v-else-if='libraries.length'>
                    <div
                        v-for='l in libraries'
                        :key='l.library.guid'
                        class='mb-2'
                    >
                        <div class='text-muted'>
                            From {{ l.library.name }}:
                        </div>
                        <div
                            v-if='!l.templates.length'
                            class='text-muted'
                        >
                            No templates in it yet.
                        </div>
                        <ul class='list-unstyled mb-0'>
                            <li
                                v-for='f in l.templates'
                                :key='f.file'
                            >
                                <button
                                    class='btn btn-link btn-sm p-0'
                                    @click='onPickLibraryTemplate(f)'
                                >
                                    {{ f.title }}
                                </button>
                            </li>
                        </ul>
                    </div>
                </template>
                <div
                    v-else-if='!libraryMissing.length'
                    class='text-muted'
                >
                    No template library set up. Create one in Settings to share templates.
                </div>
                <div
                    v-if='libraryErrors.length'
                    class='text-warning'
                >
                    Could not read: {{ libraryErrors.join('; ') }}
                </div>
                <div
                    v-if='libraryMissing.length'
                    class='text-warning'
                >
                    {{ libraryMissing.length === 1 ? 'A library linked' : `${libraryMissing.length} libraries linked` }}
                    to your agency {{ libraryMissing.length === 1 ? 'is' : 'are' }} missing or not on your
                    channels ({{ libraryMissing.join(', ') }}). Check the channels in Settings.
                </div>
                <button
                    class='btn btn-link btn-sm'
                    @click='importOpen = false'
                >
                    Cancel
                </button>
            </div>

            <div
                v-if='pendingTemplate'
                class='border rounded p-2 mb-3 small'
            >
                <div class='fw-bold'>
                    Template{{ pendingTemplate.template.name ? `: ${pendingTemplate.template.name}` : '' }}
                </div>
                <div class='text-muted mb-1'>
                    <template v-if='pendingTemplate.template.reviewedOn'>
                        Last reviewed {{ pendingTemplate.template.reviewedOn }}. Check hospitals,
                        channels and phone numbers are still right.
                    </template>
                    <template v-else>
                        No review date. Check hospitals, channels and phone numbers are still right.
                    </template>
                </div>
                <div
                    v-if='pendingTemplate.skipped.length'
                    class='text-warning mb-2'
                >
                    Left out of this template because they are the wrong type:
                    <ul class='mb-0'>
                        <li
                            v-for='line in pendingTemplate.skipped'
                            :key='line'
                        >
                            {{ line }}
                        </li>
                    </ul>
                </div>
                <template v-if='pendingTemplate.changes.length'>
                    <div>Applying will add, and will not replace anything already filled in:</div>
                    <ul class='mb-2'>
                        <li
                            v-for='line in pendingTemplate.changes'
                            :key='line'
                        >
                            {{ line }}
                        </li>
                    </ul>
                    <button
                        class='btn btn-primary btn-sm me-2'
                        @click='onApplyTemplate'
                    >
                        Apply template
                    </button>
                </template>
                <div
                    v-else
                    class='mb-2'
                >
                    This IAP already has everything the template holds. Nothing to add.
                </div>
                <button
                    class='btn btn-link btn-sm'
                    @click='pendingTemplate = null'
                >
                    Cancel
                </button>
            </div>

            <!-- Header / 202 -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 202 — Objectives &amp; Header
                    </p>
                </template>

                <div class='row g-2'>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='opFrom'
                            label='Operational Period — From'
                            type='datetime-local'
                        />
                    </div>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='opTo'
                            label='Operational Period — To'
                            type='datetime-local'
                        />
                    </div>
                </div>

                <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                    Objectives
                </p>
                <div
                    v-for='(_, i) in plan.objectives'
                    :key='`obj-${i}`'
                    class='d-flex gap-2 mb-1'
                >
                    <span class='text-muted small pt-2'>{{ i + 1 }}</span>
                    <div class='flex-grow-1'>
                        <TablerInput v-model='plan.objectives[i]' />
                    </div>
                    <button
                        class='btn btn-outline-danger btn-sm'
                        @click='plan.objectives.splice(i, 1)'
                    >
                        ×
                    </button>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mt-1'
                    @click='plan.objectives.push("")'
                >
                    + Objective
                </button>

                <div class='row g-2 mt-2'>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='plan.commandEmphasis'
                            label='Command Emphasis'
                            :rows='3'
                        />
                    </div>
                    <div class='col-md-6'>
                        <TablerInput
                            v-model='plan.situationalAwareness'
                            label='General Situational Awareness'
                            :rows='3'
                        />
                    </div>
                    <div class='col-md-3'>
                        <label class='form-label'>Site Safety Plan Required</label>
                        <select
                            v-model='plan.siteSafetyRequired'
                            class='form-select form-select-sm'
                        >
                            <option value='' />
                            <option value='yes'>
                                Yes
                            </option>
                            <option value='no'>
                                No
                            </option>
                        </select>
                    </div>
                    <div class='col-md-9'>
                        <TablerInput
                            v-model='plan.siteSafetyLocation'
                            label='Site Safety Plan Location'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.preparedBy'
                            label='Prepared By'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.preparedByPosition'
                            label='Position / Title'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.approvedBy'
                            label='Approved By (IC)'
                        />
                    </div>
                </div>
            </TablerBorder>

            <!-- 203 organization -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 203 / 207 — Organization
                    </p>
                </template>
                <p class='form-text mt-0'>
                    <template v-if='!chartAppliesToOp(props.op)'>
                        This OP is {{ props.op.status }}: its names stay as saved and
                        no longer follow the Personnel org chart.
                    </template>
                    <template v-else>
                        Set these positions on the Personnel org chart: each named box
                        there replaces the name here when the IAP opens, and closing
                        the OP saves them with its IAP.
                        <button
                            type='button'
                            class='btn btn-link btn-sm p-0 align-baseline'
                            title='Open the Personnel org chart to name the ICS positions'
                            @click='selectKey("organization")'
                        >
                            Open Personnel
                        </button>
                    </template>
                </p>
                <div class='row g-2'>
                    <div
                        v-for='row in orgFields'
                        :key='row.key'
                        class='col-md-4'
                    >
                        <TablerInput
                            v-model='plan.org[row.key]'
                            :label='row.label'
                        />
                    </div>
                    <div
                        v-for='b in BRANCH_SLOTS'
                        :key='`branch-${b}`'
                        class='col-md-4'
                    >
                        <TablerInput
                            :model-value='plan.org.branchDirectors[b] ?? ""'
                            :label='`Branch ${b + 1} Director`'
                            @update:model-value='setBranchDirector(b, $event)'
                        />
                    </div>
                </div>

                <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                    Divisions / Groups
                </p>
                <p class='form-text mt-0'>
                    These become the Division/Group rows on ICS-203, and each assignment
                    picks one to fill §3 of its ICS-204.
                </p>
                <div
                    v-for='(d, i) in plan.divisions'
                    :key='d.id'
                    class='row g-2 mb-1'
                >
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='d.name'
                            :label='i === 0 ? "Division / Group" : undefined'
                        />
                    </div>
                    <div class='col-md-5'>
                        <TablerInput
                            v-model='d.supervisor'
                            :label='i === 0 ? "Supervisor" : undefined'
                        />
                    </div>
                    <div class='col-md-2'>
                        <label
                            v-if='i === 0'
                            class='form-label'
                        >Branch</label>
                        <select
                            class='form-select'
                            :aria-label='`Branch for division ${d.name}`'
                            :value='d.branch ?? ""'
                            @change='setDivisionBranch(d, ($event.target as HTMLSelectElement).value)'
                        >
                            <option value=''>
                                —
                            </option>
                            <option
                                v-for='b in BRANCH_SLOTS'
                                :key='b'
                                :value='b'
                            >
                                {{ b + 1 }}
                            </option>
                        </select>
                    </div>
                    <div class='col-md-2 d-flex align-items-end'>
                        <button
                            class='btn btn-outline-danger btn-sm'
                            @click='plan.divisions.splice(i, 1)'
                        >
                            Remove
                        </button>
                    </div>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mt-1'
                    @click='plan.divisions.push(blankDivision(plan.divisions.length))'
                >
                    + Division
                </button>
            </TablerBorder>

            <!-- 204 assignments -->
            <TablerBorder
                v-if='plan.assignments.length'
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 204 — Assignments ({{ plan.assignments.length }})
                    </p>
                </template>

                <div
                    v-for='(a, ai) in plan.assignments'
                    :key='a.assignmentId || `${ai}-${a.segmentUid}`'
                    class='cloudtak-accent border rounded-3 mb-2 p-2'
                >
                    <div class='row g-2'>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='a.label'
                                label='Division / Segment'
                            />
                        </div>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='a.supervisor'
                                label='Supervisor / Team'
                            />
                        </div>
                        <div class='col-md-6'>
                            <TablerInput
                                v-model='a.workAssignment'
                                label='Work Assignment'
                            />
                        </div>
                        <div class='col-md-3'>
                            <label class='form-label'>Division / Group</label>
                            <select
                                v-model='a.divisionId'
                                class='form-select form-select-sm'
                            >
                                <option value='' />
                                <option
                                    v-for='d in plan.divisions'
                                    :key='d.id'
                                    :value='d.id'
                                >
                                    {{ d.name }}{{ d.supervisor ? ` — ${d.supervisor}` : '' }}
                                </option>
                            </select>
                        </div>
                        <div class='col-12'>
                            <TablerInput
                                v-model='a.specialInstructions'
                                label='Special Instructions'
                            />
                        </div>
                    </div>

                    <p class='text-uppercase text-white-50 small mb-1 mt-2'>
                        §8 Communications — Name / Function &amp; Contact
                    </p>
                    <div
                        v-for='(c, ci) in a.contacts'
                        :key='`ct-${ai}-${ci}`'
                        class='row g-1 mb-1'
                    >
                        <div class='col-md-5'>
                            <TablerInput
                                v-model='c.nameFunction'
                                :label='ci === 0 ? "Name / Function" : undefined'
                                placeholder='e.g. Team 3 Leader — J. Smith'
                            />
                        </div>
                        <div class='col-md-5'>
                            <TablerInput
                                v-model='c.contact'
                                :label='ci === 0 ? "Primary Contact (cell / radio)" : undefined'
                            />
                        </div>
                        <div class='col-md-2 d-flex align-items-end'>
                            <button
                                class='btn btn-outline-danger btn-sm'
                                @click='a.contacts.splice(ci, 1)'
                            >
                                ×
                            </button>
                        </div>
                    </div>
                    <button
                        class='btn btn-outline-primary btn-sm mb-2'
                        :disabled='a.contacts.length >= 4'
                        @click='a.contacts.push(blankContactRow())'
                    >
                        + Contact
                    </button>
                    <p
                        v-if='a.contacts.length >= 4'
                        class='form-text mt-0'
                    >
                        ICS-204 §8 holds four rows.
                    </p>

                    <p class='text-uppercase text-white-50 small mb-1 mt-2'>
                        Resources
                    </p>
                    <div
                        v-for='(r, ri) in a.resources'
                        :key='`res-${ai}-${ri}`'
                        class='row g-1 mb-1'
                    >
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='r.identifier'
                                :label='ri === 0 ? "Identifier" : undefined'
                            />
                        </div>
                        <div class='col-md-2'>
                            <TablerInput
                                v-model='r.leader'
                                :label='ri === 0 ? "Leader" : undefined'
                            />
                        </div>
                        <div class='col-md-1'>
                            <TablerInput
                                v-model='r.persons'
                                :label='ri === 0 ? "#" : undefined'
                            />
                        </div>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='r.contact'
                                :label='ri === 0 ? "Contact" : undefined'
                            />
                        </div>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='r.reporting'
                                :label='ri === 0 ? "Reporting location / notes" : undefined'
                            />
                        </div>
                    </div>
                    <button
                        class='btn btn-outline-primary btn-sm'
                        @click='a.resources.push({ identifier: "", leader: "", persons: "", contact: "", reporting: "" })'
                    >
                        + Resource
                    </button>
                </div>
            </TablerBorder>

            <!-- 205 comms -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 205 — Communications Plan
                    </p>
                </template>
                <p class='form-text mt-0'>
                    Carried forward from the previous operational period when available.
                    The official form holds 8 channel rows.
                </p>
                <div class='table-responsive'>
                    <table class='table table-sm small mb-0'>
                        <thead>
                            <tr>
                                <th>Zone/Grp</th><th>Ch</th><th>Function</th><th>Channel Name</th>
                                <th>Assignment</th><th>RX Freq</th><th>RX Tone</th>
                                <th>TX Freq</th><th>TX Tone</th><th>Mode</th><th>Remarks</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for='(c, i) in plan.comms'
                                :key='`c-${i}`'
                            >
                                <td><TablerInput v-model='c.zone' /></td>
                                <td><TablerInput v-model='c.ch' /></td>
                                <td><TablerInput v-model='c.func' /></td>
                                <td><TablerInput v-model='c.channelName' /></td>
                                <td><TablerInput v-model='c.assignment' /></td>
                                <td><TablerInput v-model='c.rxFreq' /></td>
                                <td><TablerInput v-model='c.rxTone' /></td>
                                <td><TablerInput v-model='c.txFreq' /></td>
                                <td><TablerInput v-model='c.txTone' /></td>
                                <td><TablerInput v-model='c.mode' /></td>
                                <td><TablerInput v-model='c.remarks' /></td>
                                <td>
                                    <button
                                        class='btn btn-outline-danger btn-sm'
                                        @click='plan.comms.splice(i, 1)'
                                    >
                                        ×
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mt-2'
                    :disabled='plan.comms.length >= 8'
                    @click='plan.comms.push(blankCommsRow())'
                >
                    + Channel
                </button>
                <div class='row g-2 mt-1'>
                    <div class='col-md-8'>
                        <TablerInput
                            v-model='plan.commsSpecialInstructions'
                            label='Special Instructions (ICS-205 §5)'
                            :rows='2'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.preparers.ics205'
                            label='Prepared by — Comms Unit Leader'
                            :placeholder='plan.preparedBy'
                        />
                    </div>
                </div>
            </TablerBorder>

            <!-- 205A communications list -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 205A — Communications List
                    </p>
                </template>
                <label class='form-check d-flex align-items-center gap-2 mb-2'>
                    <input
                        v-model='plan.includeForms.ics205a'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label'>Include ICS 205A in this IAP</span>
                </label>
                <template v-if='plan.includeForms.ics205a'>
                    <p class='form-text mt-0'>
                        Who is on the incident and how to reach them — seeded from the
                        command staff, carried forward between operational periods.
                        The official form holds 34 rows.
                    </p>
                    <div
                        v-for='(row, i) in plan.commsList'
                        :key='`cl-${i}`'
                        class='row g-1 mb-1'
                    >
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='row.position'
                                :label='i === 0 ? "Incident Assigned Position" : undefined'
                            />
                        </div>
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='row.name'
                                :label='i === 0 ? "Name" : undefined'
                            />
                        </div>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='row.contact'
                                :label='i === 0 ? "Method(s) of Contact" : undefined'
                            />
                        </div>
                        <div class='col-md-1 d-flex align-items-end'>
                            <button
                                class='btn btn-outline-danger btn-sm'
                                @click='plan.commsList.splice(i, 1)'
                            >
                                ×
                            </button>
                        </div>
                    </div>
                    <div class='d-flex gap-2 mt-2'>
                        <button
                            class='btn btn-outline-primary btn-sm'
                            :disabled='plan.commsList.length >= 34'
                            @click='plan.commsList.push(blankCommsListRow())'
                        >
                            + Contact
                        </button>
                        <button
                            class='btn btn-outline-secondary btn-sm'
                            @click='addAssignmentContacts'
                        >
                            Add assignment contacts
                        </button>
                    </div>
                </template>
            </TablerBorder>

            <!-- 206 medical + 208 safety -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 206 Medical &amp; ICS 208 Safety
                    </p>
                </template>
                <p class='form-text mt-0'>
                    Fill in the rows to complete the official ICS 206 table by table. Each table also
                    has an Other notes box for anything that does not fit; where a table has rows, its
                    notes print under Special Medical Emergency Procedures.
                </p>

                <div class='fw-bold small mb-1'>
                    Medical aid stations <span class='text-muted fw-normal'>(up to {{ AID_STATION_ROWS }})</span>
                </div>
                <div
                    v-for='(row, i) in plan.medical.aidStationRows ?? []'
                    :key='`aid-${i}`'
                    class='row g-1 mb-1'
                >
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.name'
                            :label='i === 0 ? "Name" : undefined'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.location'
                            :label='i === 0 ? "Location" : undefined'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.contact'
                            :label='i === 0 ? "Contact / frequency" : undefined'
                        />
                    </div>
                    <div class='col-md-2'>
                        <label
                            v-if='i === 0'
                            class='form-label'
                        >Paramedics on site?</label>
                        <select
                            v-model='row.paramedics'
                            class='form-select'
                            aria-label='Paramedics on site'
                        >
                            <option value=''>
                                —
                            </option>
                            <option value='yes'>
                                Yes
                            </option>
                            <option value='no'>
                                No
                            </option>
                        </select>
                    </div>
                    <div class='col-md-1 d-flex align-items-end'>
                        <button
                            class='btn btn-outline-danger btn-sm'
                            :aria-label='`Remove aid station ${i + 1}`'
                            @click='plan.medical.aidStationRows?.splice(i, 1)'
                        >
                            ×
                        </button>
                    </div>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mb-3'
                    :disabled='(plan.medical.aidStationRows?.length ?? 0) >= AID_STATION_ROWS'
                    @click='(plan.medical.aidStationRows ??= []).push(blankAidStationRow())'
                >
                    + Aid station
                </button>
                <details
                    v-if='(plan.medical.aidStationRows?.length ?? 0) > 0'
                    class='mb-3'
                    :open='notesOpen.aid || !!plan.medical.aidStations.trim()'
                    @toggle='notesOpen.aid = ($event.target as HTMLDetailsElement).open'
                    @input='notesOpen.aid = true'
                >
                    <summary class='small text-muted'>
                        Other notes (aid stations), printed under Special Medical Emergency Procedures
                    </summary>
                    <TablerInput
                        v-model='plan.medical.aidStations'
                        label='Other notes'
                        :rows='2'
                    />
                </details>
                <div
                    v-else
                    class='mb-3'
                >
                    <TablerInput
                        v-model='plan.medical.aidStations'
                        label='Aid stations, in your own words (prints in the first row)'
                        :rows='2'
                    />
                </div>

                <div class='fw-bold small mb-1'>
                    Transportation <span class='text-muted fw-normal'>(ambulance services, up to {{ AMBULANCE_ROWS }})</span>
                </div>
                <div
                    v-for='(row, i) in plan.medical.ambulanceRows ?? []'
                    :key='`amb-${i}`'
                    class='row g-1 mb-1'
                >
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.service'
                            :label='i === 0 ? "Ambulance service" : undefined'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.location'
                            :label='i === 0 ? "Location" : undefined'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='row.contact'
                            :label='i === 0 ? "Contact / frequency" : undefined'
                        />
                    </div>
                    <div class='col-md-2'>
                        <label
                            v-if='i === 0'
                            class='form-label'
                        >Level of service</label>
                        <select
                            v-model='row.level'
                            class='form-select'
                            aria-label='Level of service'
                        >
                            <option value=''>
                                —
                            </option>
                            <option value='ALS'>
                                ALS
                            </option>
                            <option value='BLS'>
                                BLS
                            </option>
                        </select>
                    </div>
                    <div class='col-md-1 d-flex align-items-end'>
                        <button
                            class='btn btn-outline-danger btn-sm'
                            :aria-label='`Remove ambulance service ${i + 1}`'
                            @click='plan.medical.ambulanceRows?.splice(i, 1)'
                        >
                            ×
                        </button>
                    </div>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mb-3'
                    :disabled='(plan.medical.ambulanceRows?.length ?? 0) >= AMBULANCE_ROWS'
                    @click='(plan.medical.ambulanceRows ??= []).push(blankAmbulanceRow())'
                >
                    + Ambulance service
                </button>
                <details
                    v-if='(plan.medical.ambulanceRows?.length ?? 0) > 0'
                    class='mb-3'
                    :open='notesOpen.amb || !!plan.medical.transportation.trim()'
                    @toggle='notesOpen.amb = ($event.target as HTMLDetailsElement).open'
                    @input='notesOpen.amb = true'
                >
                    <summary class='small text-muted'>
                        Other notes (transportation), printed under Special Medical Emergency Procedures
                    </summary>
                    <TablerInput
                        v-model='plan.medical.transportation'
                        label='Other notes'
                        :rows='2'
                    />
                </details>
                <div
                    v-else
                    class='mb-3'
                >
                    <TablerInput
                        v-model='plan.medical.transportation'
                        label='Transportation, in your own words (prints in the first row)'
                        :rows='2'
                    />
                </div>

                <div class='fw-bold small mb-1'>
                    Hospitals <span class='text-muted fw-normal'>(up to {{ HOSPITAL_ROWS }})</span>
                </div>
                <div
                    v-for='(row, i) in plan.medical.hospitalRows ?? []'
                    :key='`hosp-${i}`'
                    class='border rounded-2 p-2 mb-2'
                >
                    <div class='row g-1'>
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='row.name'
                                label='Hospital name'
                            />
                        </div>
                        <div class='col-md-4'>
                            <TablerInput
                                v-model='row.address'
                                label='Address or lat/long'
                            />
                        </div>
                        <div class='col-md-3'>
                            <TablerInput
                                v-model='row.contact'
                                label='Contact / frequency'
                            />
                        </div>
                        <div class='col-md-1 d-flex align-items-end'>
                            <button
                                class='btn btn-outline-danger btn-sm'
                                :aria-label='`Remove hospital ${i + 1}`'
                                @click='plan.medical.hospitalRows?.splice(i, 1)'
                            >
                                ×
                            </button>
                        </div>
                    </div>
                    <div class='row g-1 mt-1 align-items-end'>
                        <div class='col-6 col-md-2'>
                            <TablerInput
                                v-model='row.airTime'
                                label='Air travel'
                            />
                        </div>
                        <div class='col-6 col-md-2'>
                            <TablerInput
                                v-model='row.groundTime'
                                label='Ground travel'
                            />
                        </div>
                        <div class='col-6 col-md-2'>
                            <label class='form-check mb-2'>
                                <input
                                    v-model='row.traumaCenter'
                                    type='checkbox'
                                    class='form-check-input'
                                >
                                <span class='form-check-label'>Trauma center</span>
                            </label>
                        </div>
                        <div class='col-6 col-md-2'>
                            <TablerInput
                                v-model='row.traumaLevel'
                                label='Trauma level'
                            />
                        </div>
                        <div class='col-6 col-md-2'>
                            <label class='form-label'>Burn center</label>
                            <select
                                v-model='row.burnCenter'
                                class='form-select'
                                aria-label='Burn center'
                            >
                                <option value=''>
                                    —
                                </option>
                                <option value='yes'>
                                    Yes
                                </option>
                                <option value='no'>
                                    No
                                </option>
                            </select>
                        </div>
                        <div class='col-6 col-md-2'>
                            <label class='form-label'>Helipad</label>
                            <select
                                v-model='row.helipad'
                                class='form-select'
                                aria-label='Helipad'
                            >
                                <option value=''>
                                    —
                                </option>
                                <option value='yes'>
                                    Yes
                                </option>
                                <option value='no'>
                                    No
                                </option>
                            </select>
                        </div>
                    </div>
                </div>
                <button
                    class='btn btn-outline-primary btn-sm mb-3'
                    :disabled='(plan.medical.hospitalRows?.length ?? 0) >= HOSPITAL_ROWS'
                    @click='(plan.medical.hospitalRows ??= []).push(blankHospitalRow())'
                >
                    + Hospital
                </button>
                <details
                    v-if='(plan.medical.hospitalRows?.length ?? 0) > 0'
                    class='mb-3'
                    :open='notesOpen.hosp || !!plan.medical.hospitals.trim()'
                    @toggle='notesOpen.hosp = ($event.target as HTMLDetailsElement).open'
                    @input='notesOpen.hosp = true'
                >
                    <summary class='small text-muted'>
                        Other notes (hospitals), printed under Special Medical Emergency Procedures
                    </summary>
                    <TablerInput
                        v-model='plan.medical.hospitals'
                        label='Other notes'
                        :rows='2'
                    />
                </details>
                <div
                    v-else
                    class='mb-3'
                >
                    <TablerInput
                        v-model='plan.medical.hospitals'
                        label='Hospitals, in your own words (prints in the first row)'
                        :rows='2'
                    />
                </div>

                <div class='row g-2'>
                    <div class='col-12'>
                        <TablerInput
                            v-model='plan.medical.emergencyProcedures'
                            label='Special Medical Emergency Procedures'
                            :rows='2'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.preparers.ics206'
                            label='Prepared by — Medical Unit Leader'
                            :placeholder='plan.preparedBy'
                        />
                    </div>
                    <div class='col-12'>
                        <TablerInput
                            v-model='plan.safetyMessage'
                            label='Safety Message (ICS 208)'
                            :rows='4'
                        />
                    </div>
                </div>
                <p class='form-text mb-0'>
                    ICS 206 is included in the IAP only when the medical plan has content.
                </p>
            </TablerBorder>

            <!-- 220 UAS -->
            <TablerBorder
                class='cloudtak-accent text-white mb-3'
                :fill-height='false'
                :shadow='false'
                gap='sm'
            >
                <template #label>
                    <p class='text-uppercase text-white-50 small mb-0'>
                        ICS 220 — UAS Operations
                    </p>
                </template>
                <label class='form-check d-flex align-items-center gap-2 mb-2'>
                    <input
                        v-model='plan.uas.include'
                        type='checkbox'
                        class='form-check-input'
                    >
                    <span class='form-check-label'>
                        Include ICS 220 in this IAP
                        <span
                            v-if='hasUas'
                            class='text-muted'
                        >(a UAS resource is assigned to this OP)</span>
                    </span>
                </label>
                <div
                    v-if='plan.uas.include'
                    class='row g-2'
                >
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='plan.uas.sunrise'
                            label='Sunrise'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='plan.uas.sunset'
                            label='Sunset'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='plan.uas.tfrAltitude'
                            label='TFR Altitude'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='plan.uas.tfrCenter'
                            label='TFR Center Point'
                        />
                    </div>
                    <div class='col-md-3'>
                        <TablerInput
                            v-model='plan.uas.briefingTime'
                            label='Briefing Time'
                        />
                    </div>
                    <div class='col-md-4'>
                        <TablerInput
                            v-model='plan.preparers.ics220'
                            label='Prepared by — Air Ops'
                            :placeholder='plan.preparedBy'
                        />
                    </div>
                    <div class='col-md-9'>
                        <TablerInput
                            v-model='plan.uas.briefingLocation'
                            label='Briefing Location'
                        />
                    </div>
                </div>

                <template v-if='plan.uas.include'>
                    <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                        §10 Aircraft
                    </p>
                    <p class='form-text mt-0'>
                        Five per page — additional aircraft continue on repeat ICS-220 pages
                        appended to the IAP.
                    </p>
                    <div class='table-responsive'>
                        <table class='table table-sm small mb-0'>
                            <thead>
                                <tr>
                                    <th>FAA N# / ID</th><th>Category/Kind/Type</th><th>Make/Model</th>
                                    <th>Base / Owner</th><th>Available</th><th>Start</th>
                                    <th>Remarks</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for='(ac, i) in plan.uas.aircraft'
                                    :key='`ac-${i}`'
                                >
                                    <td><TablerInput v-model='ac.faaId' /></td>
                                    <td><TablerInput v-model='ac.category' /></td>
                                    <td><TablerInput v-model='ac.makeModel' /></td>
                                    <td><TablerInput v-model='ac.baseOwner' /></td>
                                    <td><TablerInput v-model='ac.available' /></td>
                                    <td><TablerInput v-model='ac.start' /></td>
                                    <td><TablerInput v-model='ac.remarks' /></td>
                                    <td>
                                        <button
                                            class='btn btn-outline-danger btn-sm'
                                            @click='plan.uas.aircraft.splice(i, 1)'
                                        >
                                            ×
                                        </button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <button
                        class='btn btn-outline-primary btn-sm mt-2'
                        @click='plan.uas.aircraft.push(blankAircraftRow())'
                    >
                        + Aircraft
                    </button>
                    <span
                        v-if='plan.uas.aircraft.length > 5'
                        class='form-text ms-2'
                    >
                        {{ Math.ceil(plan.uas.aircraft.length / 5) }} ICS-220 pages will be generated.
                    </span>
                </template>
            </TablerBorder>
        </template>
    </div>
</template>

<script setup lang='ts'>
import { dataSyncBtn } from '../../../lib/dataSyncStyle.ts';
import { computed, onMounted, reactive, ref } from 'vue';
import { TablerBorder, TablerInlineAlert, TablerInput } from '@tak-ps/vue-tabler';
import { useIncident } from '../../../composables/useIncident.ts';
import { incidentTypeFor, linkedTemplateLibraryGuids } from '../../../composables/usePluginSettings.ts';
import type { OpPeriodRegistryEntry } from '../../../domain/entities.ts';
import {
    buildIapSections,
    iapFormPlanFor,
    loadIapInputs,
    type IapContext,
} from '../../../lib/iapData.ts';
import { buildIapPdf, saveIapPdf } from '../../../lib/iapPdf.ts';
import { useStoredFlag } from '../../../composables/useStoredFlag.ts';
import { buildIapMaps } from '../../../lib/iapMaps.ts';
import { applyTemplate, parseTemplate, templateFromPlan, type IapTemplate } from '../../../lib/iapTemplate.ts';
import { localDateString } from '../../../lib/localTime.ts';
import { loadOwnerToken } from '../../../lib/pluginSettings.ts';
import {
    templateFileName,
    type LibraryDataSync,
    type LibraryListing,
    type LibraryTemplateFile,
} from '../../../lib/templateLibrary.ts';
import {
    loadTemplateLibraries,
    readLibraryTemplate,
    saveLibraryTemplate,
} from '../../../lib/templateLibraryStore.ts';
import {
    AID_STATION_ROWS,
    AMBULANCE_ROWS,
    HOSPITAL_ROWS,
    blankAidStationRow,
    blankAmbulanceRow,
    blankHospitalRow,
} from '../../../lib/iapMedical.ts';
import {
    blankAircraftRow,
    blankCommsListRow,
    blankCommsRow,
    blankContactRow,
    blankDivision,
    loadIapPlan,
    loadPreviousIapPlan,
    prefillIapPlan,
    saveIapPlan,
    type IapDivision,
    type IapPlan,
} from '../../../lib/iapPlanPersistence.ts';
import { applyChartToIapPlan, chartAppliesToOp, iapOrgFromChart } from '../../../lib/iapOrgChart.ts';

const props = defineProps<{
    op: OpPeriodRegistryEntry;
    registry: OpPeriodRegistryEntry[];
    category: string;
}>();

const emit = defineEmits<{ close: [] }>();

const { activeMission, selectKey } = useIncident();

const plan = ref<IapPlan | null>(null);
const ctx = ref<IapContext>({
    incidentName: '',
    incidentNumber: '',
    category: props.category,
    extendedIcs: incidentTypeFor(props.category).extendedIcs,
});
const hasUas = ref(false);
const loading = ref(false);
const busy = ref(false);
/** Generate-button text while maps are drawn. */
const progress = ref('');
const includeMaps = useStoredFlag('incident-manager:iap-204-maps');
/** Keep the forms' fields live for edits in a PDF reader (#33). */
const editableFields = useStoredFlag('incident-manager:iap-editable');
const error = ref('');
const notice = ref('');

/** ICS forms print MM/DD/YYYY + HHMM; the UI edits one datetime-local value. */
function toLocalInput(date: string, time: string): string {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
    if (!m) return '';
    const hhmm = time.trim().padStart(4, '0');
    return `${m[3]}-${m[1]}-${m[2]}T${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
}

function fromLocalInput(value: string): { date: string; time: string } {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
    if (!m) return { date: '', time: '' };
    return { date: `${m[2]}/${m[3]}/${m[1]}`, time: `${m[4]}${m[5]}` };
}

const opFrom = computed({
    get: () => (plan.value ? toLocalInput(plan.value.dateFrom, plan.value.timeFrom) : ''),
    set: (value: string) => {
        if (!plan.value) return;
        const { date, time } = fromLocalInput(value);
        plan.value.dateFrom = date;
        plan.value.timeFrom = time;
    },
});

const opTo = computed({
    get: () => (plan.value ? toLocalInput(plan.value.dateTo, plan.value.timeTo) : ''),
    set: (value: string) => {
        if (!plan.value) return;
        const { date, time } = fromLocalInput(value);
        plan.value.dateTo = date;
        plan.value.timeTo = time;
    },
});

const orgFields = [
    { key: 'incidentCommander', label: 'Incident Commander' },
    { key: 'deputy', label: 'Deputy' },
    { key: 'safetyOfficer', label: 'Safety Officer' },
    { key: 'publicInformationOfficer', label: 'Public Information Officer' },
    { key: 'liaisonOfficer', label: 'Liaison Officer' },
    { key: 'operationsChief', label: 'Operations Section Chief' },
    { key: 'planningChief', label: 'Planning Section Chief' },
    { key: 'logisticsChief', label: 'Logistics Section Chief' },
    { key: 'financeChief', label: 'Finance / Admin Chief' },
    { key: 'airOpsBranchDirector', label: 'Air Ops Branch Director' },
    { key: 'resourcesUnit', label: 'Resources Unit' },
    { key: 'situationUnit', label: 'Situation Unit' },
    { key: 'documentationUnit', label: 'Documentation Unit' },
    { key: 'demobilizationUnit', label: 'Demobilization Unit' },
    { key: 'supportBranchDirector', label: 'Support Branch Director' },
    { key: 'supplyUnit', label: 'Supply Unit' },
    { key: 'facilitiesUnit', label: 'Facilities Unit' },
    { key: 'groundSupportUnit', label: 'Ground Support Unit' },
    { key: 'serviceBranchDirector', label: 'Service Branch Director' },
    { key: 'communicationsUnit', label: 'Communications Unit' },
    { key: 'medicalUnit', label: 'Medical Unit' },
    { key: 'foodUnit', label: 'Food Unit' },
] as const;

/** The ICS 203 has three Branch blocks. */
const BRANCH_SLOTS = [0, 1, 2] as const;

function setBranchDirector(index: number, value: string): void {
    if (!plan.value) return;
    const list = plan.value.org.branchDirectors;
    while (list.length <= index) list.push('');
    list[index] = value;
}

function setDivisionBranch(d: IapDivision, value: string): void {
    if (value === '') delete d.branch;
    else d.branch = Number(value);
}

const formsLabel = computed(() => {
    if (!plan.value) return '';
    return iapFormPlanFor(plan.value, ctx.value, hasUas.value)
        .map((id) => id.replace('ics', 'ICS-').toUpperCase().replace('ICS-220', 'ICS-220 UAS'))
        .join(' · ');
});

async function load(prefer: 'saved' | 'prefill' = 'saved'): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt) return;
    loading.value = true;
    error.value = '';
    try {
        const inputs = await loadIapInputs(mission, props.op, { category: props.category });
        ctx.value = {
            incidentName: inputs.incidentName,
            incidentNumber: inputs.incidentNumber,
            category: props.category,
            extendedIcs: incidentTypeFor(props.category).extendedIcs,
        };
        hasUas.value = inputs.hasUas;

        const saved = prefer === 'saved' ? await loadIapPlan(mission, props.op.opNumber) : null;
        if (saved) {
            // The Personnel chart's names replace the saved ones (#83).
            plan.value = inputs.orgChart
                ? applyChartToIapPlan(saved, iapOrgFromChart(inputs.orgChart))
                : saved;
        } else {
            const previous = await loadPreviousIapPlan(mission, props.op.opNumber, props.registry);
            plan.value = prefillIapPlan(inputs, previous);
            notice.value = previous
                ? `Prefilled from incident data and OP${previous.opNumber}'s plan — review before generating.`
                : 'Prefilled from incident data — review and fill in comms, medical, and safety.';
        }
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        loading.value = false;
    }
}

/** Pull each assignment's contact into the 205A list (skipping duplicates). */
function addAssignmentContacts(): void {
    if (!plan.value) return;
    for (const a of plan.value.assignments) {
        for (const c of a.contacts) {
            const name = c.nameFunction.trim();
            if (!name) continue;
            if (plan.value.commsList.some((r) => r.name.trim() === name)) continue;
            plan.value.commsList.push({
                position: a.label,
                name,
                contact: c.contact,
            });
        }
    }
}

async function onSave(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt || !plan.value) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        await saveIapPlan(mission, plan.value);
        notice.value = `Saved the IAP for OP${plan.value.opNumber} to the MGMT DataSync.`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

/** Which "Other notes" folds the user opened, so one stays open while its text is cleared. */
const notesOpen = reactive({ aid: false, amb: false, hosp: false });

const templateInput = ref<HTMLInputElement | null>(null);
const pendingTemplate = ref<{ template: IapTemplate; changes: string[]; skipped: string[] } | null>(null);

function previewTemplate(text: string): void {
    if (!plan.value) return;
    const parsed = parseTemplate(text);
    if ('error' in parsed) {
        error.value = parsed.error;
        return;
    }
    pendingTemplate.value = {
        template: parsed.template,
        changes: applyTemplate(plan.value, parsed.template).changes,
        skipped: parsed.skipped,
    };
}

async function onTemplateChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    pendingTemplate.value = null;
    error.value = ''; notice.value = '';
    if (!file) return;
    previewTemplate(await file.text());
}

const importOpen = ref(false);
/** The agency's linked template libraries (else every one on the user's channels), newest first. */
const libraries = ref<LibraryListing[]>([]);
const libraryErrors = ref<string[]>([]);
/** Linked libraries that are missing or not on the user's channels. */
const libraryMissing = ref<string[]>([]);
const libraryLoading = ref(false);
const editableLibraries = computed(() => libraries.value.filter((l) => l.editable));
const libraryCanAdd = computed(() => editableLibraries.value.length > 0);

async function loadLibrary(quiet = false): Promise<void> {
    libraryLoading.value = true;
    try {
        const loaded = await loadTemplateLibraries(linkedTemplateLibraryGuids());
        libraries.value = loaded.listings;
        libraryErrors.value = loaded.errors;
        libraryMissing.value = loaded.missing;
    } catch (err) {
        libraries.value = [];
        libraryErrors.value = [];
        libraryMissing.value = [];
        if (!quiet) error.value = err instanceof Error ? err.message : String(err);
    } finally {
        libraryLoading.value = false;
    }
}

function libraryLabel(library: LibraryDataSync): string {
    return library.groups.length ? `${library.name} (${library.groups.join(', ')})` : library.name;
}

function onOpenImport(): void {
    error.value = ''; notice.value = '';
    pendingTemplate.value = null;
    saveToLibraryOpen.value = false;
    importOpen.value = true;
    void loadLibrary();
}

async function onPickLibraryTemplate(file: LibraryTemplateFile): Promise<void> {
    error.value = ''; notice.value = '';
    try {
        previewTemplate(await readLibraryTemplate(file));
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

const saveToLibraryOpen = ref(false);
const saveTargetGuid = ref('');
const saveTemplateName = ref('');
const saveTarget = computed(() => editableLibraries.value.find((l) => l.library.guid === saveTargetGuid.value) ?? null);
const saveTargetHasName = computed(() => {
    const file = templateFileName(saveTemplateName.value);
    return !!saveTemplateName.value.trim() && !!saveTarget.value?.templates.some((t) => t.file === file);
});

function onOpenSaveToLibrary(): void {
    error.value = ''; notice.value = '';
    importOpen.value = false;
    if (!editableLibraries.value.some((l) => l.library.guid === saveTargetGuid.value)) {
        saveTargetGuid.value = editableLibraries.value[0]?.library.guid ?? '';
    }
    saveTemplateName.value = ctx.value.incidentName || '';
    saveToLibraryOpen.value = true;
}

async function onSaveToLibrary(): Promise<void> {
    const target = saveTarget.value;
    const name = saveTemplateName.value.trim();
    if (!plan.value || !target || !name) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        const template = templateFromPlan(plan.value, name, localDateString());
        await saveLibraryTemplate(
            target.library.guid,
            name,
            JSON.stringify(template, null, 2),
            loadOwnerToken(target.library.guid),
        );
        notice.value = `Saved "${name}" to ${target.library.name}.`;
        saveToLibraryOpen.value = false;
        void loadLibrary();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

function onApplyTemplate(): void {
    if (!plan.value || !pendingTemplate.value) return;
    plan.value = applyTemplate(plan.value, pendingTemplate.value.template).plan;
    notice.value = 'Template applied. Review the IAP, then save.';
    pendingTemplate.value = null;
    importOpen.value = false;
}

function onSaveTemplate(): void {
    if (!plan.value) return;
    const name = window.prompt('Name for this template', ctx.value.incidentName || '');
    if (name === null) return;
    const template = templateFromPlan(plan.value, name, localDateString());
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = templateFileName(name || 'iap');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

/** Discard edits and rebuild from current incident data. */
async function onReprefill(): Promise<void> {
    if (!window.confirm('Replace this IAP with fresh data from the incident? Unsaved edits are lost.')) return;
    await load('prefill');
}

async function onGenerate(): Promise<void> {
    const mission = activeMission.value;
    if (!mission?.mgmt || !plan.value) return;
    busy.value = true;
    error.value = ''; notice.value = '';
    try {
        await saveIapPlan(mission, plan.value);
        const sections = buildIapSections(plan.value, ctx.value, hasUas.value);
        let mapNote = '';
        if (includeMaps.value && plan.value.assignments.length) {
            try {
                const maps = await buildIapMaps(mission, plan.value, ctx.value.incidentName, (done, total) => {
                    progress.value = `Drawing map ${Math.min(done + 1, total)} of ${total}…`;
                });
                const forms204 = sections.filter((s) => s.id === 'ics204');
                forms204.forEach((s, i) => { s.map = maps[i] ?? undefined; });
                const missing = maps.filter((m) => !m).length;
                if (missing) mapNote = ` ${missing} assignment${missing === 1 ? ' has' : 's have'} no segment on the map, so no map page.`;
            } catch (err) {
                mapNote = ` No 204 maps: ${err instanceof Error ? err.message : String(err)}`;
            }
        }
        progress.value = 'Building PDF…';
        const bytes = await buildIapPdf(sections, { editable: editableFields.value });
        const safe = `${ctx.value.incidentName}-OP${plan.value.opNumber}-IAP`.replace(/[^\w.-]+/g, '_');
        const where = await saveIapPdf(bytes, `${safe}.pdf`, ctx.value.incidentName);
        notice.value = `${where} (${formsLabel.value})${mapNote}`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
        progress.value = '';
    }
}

onMounted(() => {
    void load('saved');
    void loadLibrary(true);
});
</script>
