<template>
    <div>
        <!-- 1 · IPP -->
        <div
            v-if='expanded !== "ipp"'
            class='cloudtak-accent border rounded-3 text-white mb-3 px-3 py-2 d-flex align-items-center user-select-none'
            :class='openable(0) ? "cursor-pointer" : "opacity-50"'
            :style='openable(0) ? "cursor:pointer" : "cursor:not-allowed"'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='toggle("ipp", 0)'
            @keydown.enter.prevent='toggle("ipp", 0)'
            @keydown.space.prevent='toggle("ipp", 0)'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Initial Planning Point (IPP)
            </p>
            <span
                v-if='stepDone.ipp'
                class='badge bg-success text-white ms-2'
            >set</span>
            <IconLock
                v-else-if='!openable(0)'
                :size='16'
                stroke='1.5'
                class='ms-2 text-white-50'
            />
            <IconChevronDown
                class='ms-auto transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='toggle("ipp", 0)'
                    @keydown.enter.prevent='toggle("ipp", 0)'
                    @keydown.space.prevent='toggle("ipp", 0)'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Initial Planning Point (IPP)
                    </p>
                    <span
                        v-if='stepDone.ipp'
                        class='badge bg-success text-white ms-2'
                    >set</span>
                    <IconChevronDown
                        class='ms-auto transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <div>
                <TablerInput
                    v-model='ippInput'
                    label='IPP Coordinates'
                    :disabled='!!selectedObjectUid'
                    placeholder='40.0150, -105.2705 or 40 00 54 -105 16 14'
                />
                <div class='form-text'>
                    <span
                        v-if='selectedObjectUid'
                        class='text-muted'
                    >Using selected DataSync object.</span>
                    <span
                        v-else-if='ipp'
                        class='text-success'
                    >→ {{ ipp.lat.toFixed(5) }}, {{ ipp.lng.toFixed(5) }}</span>
                    <span
                        v-else-if='ippInput'
                        class='text-danger'
                    >→ unrecognized format</span>
                    <span v-else>Supports decimal degrees, DMS, DM, and MPS.</span>
                </div>

                <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                    OR Choose DataSync Object
                </p>
                <select
                    v-model='selectedObjectUid'
                    class='form-select form-select-sm'
                >
                    <option value=''>
                        — none (use coordinates above) —
                    </option>
                    <option
                        v-for='m in missionMarkers'
                        :key='m.uid'
                        :value='m.uid'
                    >
                        {{ m.callsign }}
                    </option>
                </select>
                <div
                    v-if='loadingFeatures'
                    class='form-text'
                >
                    Loading mission objects…
                </div>
                <div
                    v-else-if='!missionMarkers.length'
                    class='form-text text-muted'
                >
                    No point markers in the active DataSync.
                </div>

                <div class='mt-3'>
                    <ChoiceToggle
                        v-model='ippTypeChoice'
                        label='IPP Type'
                        :options='IPP_TYPE_OPTIONS'
                        required
                        compact
                    />
                </div>

                <div
                    v-if='showIppPrompt'
                    class='mt-3'
                >
                    <p class='form-text mb-2'>
                        Add <strong>IPP-{{ ippType }}</strong> at
                        {{ ipp?.lat?.toFixed(5) }}, {{ ipp?.lng?.toFixed(5) }}
                        to this mission's map / DataSync?
                    </p>
                    <button
                        class='btn btn-primary btn-sm me-2'
                        :disabled='settingIpp'
                        @click='onSetIpp'
                    >
                        {{ settingIpp ? 'Adding…' : 'Add' }}
                    </button>
                    <button
                        class='btn btn-outline-secondary btn-sm'
                        :disabled='settingIpp'
                        @click='ippPromptDismissed = true'
                    >
                        Not now
                    </button>
                </div>

                <button
                    class='btn btn-primary mt-3'
                    :disabled='!canSetIpp || settingIpp'
                    @click='onSetIpp'
                >
                    {{ settingIpp ? 'Setting…' : 'Set IPP' }}
                </button>
            </div>
        </TablerBorder>

        <!-- 2 · Theoretical -->
        <div
            v-if='expanded !== "theoretical"'
            class='cloudtak-accent border rounded-3 text-white mb-3 px-3 py-2 d-flex align-items-center user-select-none'
            :class='openable(1) ? "cursor-pointer" : "opacity-50"'
            :style='openable(1) ? "cursor:pointer" : "cursor:not-allowed"'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='toggle("theoretical", 1)'
            @keydown.enter.prevent='toggle("theoretical", 1)'
            @keydown.space.prevent='toggle("theoretical", 1)'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Theoretical Search Area
            </p>
            <span
                v-if='stepDone.theoretical'
                class='badge bg-success text-white ms-2'
            >added</span>
            <IconLock
                v-else-if='!openable(1)'
                :size='16'
                stroke='1.5'
                class='ms-2 text-white-50'
            />
            <span
                class='ms-auto d-inline-flex me-2'
                @click.stop
            >
                <NavHelpButton help-key='theoretical-search-area' />
            </span>
            <IconChevronDown
                class='transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='toggle("theoretical", 1)'
                    @keydown.enter.prevent='toggle("theoretical", 1)'
                    @keydown.space.prevent='toggle("theoretical", 1)'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Theoretical Search Area
                    </p>
                    <span
                        v-if='stepDone.theoretical'
                        class='badge bg-success text-white ms-2'
                    >added</span>
                    <span
                        class='ms-auto d-inline-flex me-2'
                        @click.stop
                    >
                        <NavHelpButton help-key='theoretical-search-area' />
                    </span>
                    <IconChevronDown
                        class='transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <div>
                <p class='text-uppercase text-white-50 small mb-1'>
                    Elapsed Time
                </p>
                <div
                    class='btn-group btn-group-sm mb-2'
                    role='group'
                    aria-label='Elapsed time source'
                >
                    <button
                        type='button'
                        class='btn'
                        :class='elapsedMode === "times" ? "btn-primary" : "btn-outline-secondary"'
                        @click='elapsedMode = "times"'
                    >
                        From times
                    </button>
                    <button
                        type='button'
                        class='btn'
                        :class='elapsedMode === "duration" ? "btn-primary" : "btn-outline-secondary"'
                        @click='elapsedMode = "duration"'
                    >
                        Enter duration
                    </button>
                </div>
                <template v-if='elapsedMode === "times"'>
                    <div
                        v-if='subjectOptions.length > 1'
                        class='mb-2'
                    >
                        <label class='form-label mb-1'>Subject</label>
                        <select
                            v-model='pickedSubjectId'
                            class='form-select form-select-sm'
                            aria-label='Subject whose times to use'
                            @change='onPickSubject'
                        >
                            <option
                                v-for='subject in subjectOptions'
                                :key='subject.id'
                                :value='subject.id'
                            >
                                {{ subject.label }}
                            </option>
                        </select>
                        <div class='form-text'>
                            Times come from Subject Information. Choosing another subject replaces both.
                        </div>
                    </div>
                    <TablerInput
                        v-model='timeMissing'
                        label='Time Missing'
                        type='datetime-local'
                    />
                    <TablerInput
                        v-model='timeReportedMissing'
                        label='Time Reported Missing'
                        type='datetime-local'
                    />
                </template>
                <template v-else>
                    <div class='d-flex gap-2'>
                        <div class='flex-grow-1'>
                            <label class='form-label mb-1'>Hours</label>
                            <input
                                v-model='durationHours'
                                type='number'
                                class='form-control form-control-sm'
                                min='0'
                                step='1'
                                placeholder='0'
                                aria-label='Elapsed hours'
                            >
                        </div>
                        <div class='flex-grow-1'>
                            <label class='form-label mb-1'>Minutes</label>
                            <input
                                v-model='durationMinutes'
                                type='number'
                                class='form-control form-control-sm'
                                min='0'
                                max='59'
                                step='5'
                                placeholder='0'
                                aria-label='Elapsed minutes'
                            >
                        </div>
                    </div>
                    <div class='form-text'>
                        Use when the reporting party doesn't know when the subject went missing.
                    </div>
                </template>

                <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                    Flat-Ground Travel Speed
                </p>
                <div class='d-flex gap-2 align-items-center'>
                    <input
                        v-model='speedText'
                        type='number'
                        class='form-control form-control-sm'
                        :placeholder='speedUnit === "kmh" ? "1.6" : "1.0"'
                        step='0.1'
                        min='0.1'
                        aria-label='Travel speed'
                    >
                    <div
                        class='btn-group btn-group-sm'
                        role='group'
                        aria-label='Speed unit'
                    >
                        <button
                            v-for='u in SPEED_UNITS'
                            :key='u'
                            type='button'
                            class='btn'
                            :class='speedUnit === u ? "btn-primary" : "btn-outline-secondary"'
                            @click='setSpeedUnit(u)'
                        >
                            {{ unitLabel(u) }}
                        </button>
                    </div>
                </div>
                <div class='form-text'>
                    Assumed radial speed away from the IPP.
                </div>
                <div class='d-flex flex-wrap gap-2 mt-2'>
                    <button
                        v-for='p in SPEED_PRESETS'
                        :key='p.label'
                        type='button'
                        class='btn btn-sm btn-outline-secondary speed-preset d-flex flex-column align-items-center'
                        @click='applySpeedPreset(p.mph)'
                    >
                        <span class='fw-bold'>{{ p.mph.toFixed(1) }} mph</span>
                        <span class='small text-muted fw-normal'>{{ p.label }}</span>
                    </button>
                </div>

                <div
                    v-if='theoreticalMiles'
                    class='form-text mt-2'
                >
                    Radius: <strong>{{ theoreticalMiles.toFixed(2) }} mi</strong>
                    ({{ elapsedHours.toFixed(1) }} h elapsed × {{ speedText }} {{ unitLabel(speedUnit) }})
                </div>
                <div
                    v-if='theoreticalBlockReason'
                    class='form-text text-danger'
                >
                    {{ theoreticalBlockReason }}
                </div>
                <button
                    class='btn btn-sm mt-2'
                    :class='dataSyncBtn("mgmt")'
                    :disabled='!canPushTheoretical || pushing'
                    :title='theoreticalBlockReason'
                    @click='onPushTheoretical'
                >
                    Add to MGMT DataSync
                </button>
            </div>
        </TablerBorder>

        <!-- 3 · Statistical / LPB -->
        <div
            v-if='expanded !== "statistical"'
            class='cloudtak-accent border rounded-3 text-white mb-3 px-3 py-2 d-flex align-items-center user-select-none'
            :class='openable(2) ? "cursor-pointer" : "opacity-50"'
            :style='openable(2) ? "cursor:pointer" : "cursor:not-allowed"'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='toggle("statistical", 2)'
            @keydown.enter.prevent='toggle("statistical", 2)'
            @keydown.space.prevent='toggle("statistical", 2)'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Statistical Search Area (LPB)
            </p>
            <span
                v-if='stepDone.statistical'
                class='badge bg-success text-white ms-2'
            >added</span>
            <IconLock
                v-else-if='!openable(2)'
                :size='16'
                stroke='1.5'
                class='ms-2 text-white-50'
            />
            <span
                class='ms-auto d-inline-flex me-2'
                @click.stop
            >
                <NavHelpButton help-key='statistical-search-area' />
            </span>
            <IconChevronDown
                class='transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='toggle("statistical", 2)'
                    @keydown.enter.prevent='toggle("statistical", 2)'
                    @keydown.space.prevent='toggle("statistical", 2)'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Statistical Search Area (LPB)
                    </p>
                    <span
                        v-if='stepDone.statistical'
                        class='badge bg-success text-white ms-2'
                    >added</span>
                    <span
                        class='ms-auto d-inline-flex me-2'
                        @click.stop
                    >
                        <NavHelpButton help-key='statistical-search-area' />
                    </span>
                    <IconChevronDown
                        class='transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <div>
                <TablerEnum
                    v-model='category'
                    :label='lpbIsCustom ? "LPB Category" : "Arizona Subject LPB Category"'
                    :options='categories'
                />

                <span
                    class='badge rounded-pill mb-2 mt-2'
                    :class='casesPillClass'
                >
                    Cases: {{ selectedCases }}
                </span>

                <div class='table-responsive'>
                    <table class='table table-sm table-vcenter mb-0'>
                        <thead>
                            <tr>
                                <th>Ring</th><th>Percentile</th><th>Distance</th><th>Send</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for='q in quartiles'
                                :key='q.key'
                            >
                                <td>
                                    <span :style='`color:${q.color}`'>●</span> {{ q.key }}
                                </td>
                                <td>{{ q.pct }}</td>
                                <td>{{ q.miles.toFixed(2) }} mi</td>
                                <td>
                                    <input
                                        v-model='q.selected'
                                        type='checkbox'
                                        class='form-check-input'
                                    >
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <button
                    class='btn btn-sm mt-3'
                    :class='dataSyncBtn("mgmt")'
                    :disabled='!canPushLpb || pushing'
                    @click='onPushLpb'
                >
                    {{ pushing ? 'Adding…' : 'Add selected rings to MGMT DataSync' }}
                </button>

                <div class='mt-3 pt-3 border-top'>
                    <button
                        v-if='!showCustomSource'
                        type='button'
                        class='btn btn-outline-secondary btn-sm'
                        @click='openCustomSource'
                    >
                        <IconPlus
                            :size='16'
                            class='me-1'
                        />
                        Add source
                    </button>

                    <div
                        v-else
                        class='cloudtak-accent border rounded-3 p-3'
                    >
                        <div class='d-flex align-items-center justify-content-between mb-2'>
                            <p class='text-uppercase text-white-50 small mb-0'>
                                Custom LPB Source
                            </p>
                            <button
                                type='button'
                                class='btn btn-sm btn-link text-muted p-0'
                                title='Remove custom source'
                                @click='closeCustomSource'
                            >
                                <IconX :size='18' />
                            </button>
                        </div>

                        <TablerInput
                            v-model='customSource'
                            label='Source'
                            placeholder='e.g. Regional SAR stats'
                        />

                        <TablerInput
                            v-model='customCategory'
                            label='Category'
                            placeholder='e.g. Adult hiker'
                        />

                        <p class='text-uppercase text-white-50 small mb-1 mt-2'>
                            Ranges
                        </p>
                        <div
                            v-for='(row, i) in customRanges'
                            :key='i'
                            class='input-group input-group-sm mb-2'
                        >
                            <input
                                v-model='row.label'
                                type='text'
                                class='form-control'
                                placeholder='Label (e.g. 25%)'
                                :aria-label='`Range ${i + 1} label`'
                            >
                            <input
                                v-model.number='row.distance'
                                type='number'
                                min='0'
                                step='any'
                                class='form-control'
                                placeholder='Distance'
                                style='max-width: 7rem'
                                :aria-label='`Range ${i + 1} distance`'
                            >
                            <select
                                v-model='row.unit'
                                class='form-select'
                                style='max-width: 5rem'
                                :aria-label='`Range ${i + 1} unit`'
                            >
                                <option value='mi'>
                                    mi
                                </option>
                                <option value='me'>
                                    me
                                </option>
                            </select>
                            <button
                                type='button'
                                class='btn btn-outline-secondary'
                                :disabled='customRanges.length <= 1'
                                title='Remove range'
                                @click='removeCustomRange(i)'
                            >
                                <IconX :size='16' />
                            </button>
                        </div>
                        <button
                            type='button'
                            class='btn btn-outline-secondary btn-sm mb-2'
                            :disabled='customRanges.length >= MAX_CUSTOM_RANGES'
                            @click='addCustomRange'
                        >
                            <IconPlus
                                :size='16'
                                class='me-1'
                            />
                            Add range
                        </button>
                        <div
                            v-if='customRanges.length >= MAX_CUSTOM_RANGES'
                            class='form-text mb-2'
                        >
                            Maximum of {{ MAX_CUSTOM_RANGES }} ranges.
                        </div>

                        <button
                            class='btn btn-sm d-block'
                            :class='dataSyncBtn("mgmt")'
                            :disabled='!canPushCustomLpb || pushing'
                            @click='onPushCustomLpb'
                        >
                            {{ pushing ? 'Adding…' : 'Add rings to MGMT DataSync' }}
                        </button>
                    </div>
                </div>
            </div>
        </TablerBorder>

        <!-- 4 · Subjective -->
        <div
            v-if='expanded !== "subjective"'
            class='cloudtak-accent border rounded-3 text-white mb-3 px-3 py-2 d-flex align-items-center user-select-none'
            :class='openable(3) ? "cursor-pointer" : "opacity-50"'
            :style='openable(3) ? "cursor:pointer" : "cursor:not-allowed"'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='toggle("subjective", 3)'
            @keydown.enter.prevent='toggle("subjective", 3)'
            @keydown.space.prevent='toggle("subjective", 3)'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Subjective Search Area
            </p>
            <span
                v-if='stepDone.subjective'
                class='badge bg-success text-white ms-2'
            >added</span>
            <IconLock
                v-else-if='!openable(3)'
                :size='16'
                stroke='1.5'
                class='ms-2 text-white-50'
            />
            <span
                class='ms-auto d-inline-flex me-2'
                @click.stop
            >
                <NavHelpButton help-key='subjective-search-area' />
            </span>
            <IconChevronDown
                class='transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='toggle("subjective", 3)'
                    @keydown.enter.prevent='toggle("subjective", 3)'
                    @keydown.space.prevent='toggle("subjective", 3)'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Subjective Search Area
                    </p>
                    <span
                        v-if='stepDone.subjective'
                        class='badge bg-success text-white ms-2'
                    >added</span>
                    <span
                        class='ms-auto d-inline-flex me-2'
                        @click.stop
                    >
                        <NavHelpButton help-key='subjective-search-area' />
                    </span>
                    <IconChevronDown
                        class='transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <div>
                <div class='d-flex align-items-center flex-wrap gap-2 mb-2'>
                    <span class='small text-muted'>Terrain-aware TARR and Travel Time:</span>
                    <button
                        type='button'
                        class='btn btn-sm btn-outline-primary'
                        @click='openWisarTools'
                    >
                        WiSAR Tools
                    </button>
                </div>
                <p class='text-uppercase text-white-50 small mb-1'>
                    Choose a polygon from the active DataSync
                </p>
                <select
                    v-model='subjectiveUid'
                    class='form-select form-select-sm'
                >
                    <option value=''>
                        — select a polygon —
                    </option>
                    <option
                        v-for='p in missionPolygons'
                        :key='p.uid'
                        :value='p.uid'
                    >
                        {{ p.callsign }}
                    </option>
                </select>
                <div
                    v-if='!missionPolygons.length'
                    class='form-text text-muted'
                >
                    No polygons in the active DataSync.
                </div>
                <button
                    class='btn btn-sm mt-2'
                    :class='dataSyncBtn("mgmt")'
                    :disabled='!canAddSubjective || pushing'
                    @click='onAddSubjective'
                >
                    Add to MGMT DataSync
                </button>
            </div>
        </TablerBorder>

        <!-- 5 · Deductive Reasoning -->
        <div
            v-if='expanded !== "deductive"'
            class='cloudtak-accent border rounded-3 text-white mb-3 px-3 py-2 d-flex align-items-center user-select-none'
            :class='openable(4) ? "cursor-pointer" : "opacity-50"'
            :style='openable(4) ? "cursor:pointer" : "cursor:not-allowed"'
            role='button'
            tabindex='0'
            :aria-expanded='false'
            @click='toggle("deductive", 4)'
            @keydown.enter.prevent='toggle("deductive", 4)'
            @keydown.space.prevent='toggle("deductive", 4)'
        >
            <p class='text-uppercase text-white-50 small mb-0'>
                Deductive Reasoning
            </p>
            <span
                v-if='stepDone.deductive'
                class='badge bg-success text-white ms-2'
            >added</span>
            <IconLock
                v-else-if='!openable(4)'
                :size='16'
                stroke='1.5'
                class='ms-2 text-white-50'
            />
            <span
                class='ms-auto d-inline-flex me-2'
                @click.stop
            >
                <NavHelpButton help-key='deductive-search-area' />
            </span>
            <IconChevronDown
                class='transition-transform text-white-50 rotate-180'
                :size='20'
                stroke='1.5'
            />
        </div>
        <TablerBorder
            v-else
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <div
                    class='d-flex align-items-center w-100 cursor-pointer user-select-none'
                    role='button'
                    tabindex='0'
                    :aria-expanded='true'
                    @click='toggle("deductive", 4)'
                    @keydown.enter.prevent='toggle("deductive", 4)'
                    @keydown.space.prevent='toggle("deductive", 4)'
                >
                    <p class='text-uppercase text-white-50 small mb-0'>
                        Deductive Reasoning
                    </p>
                    <span
                        v-if='stepDone.deductive'
                        class='badge bg-success text-white ms-2'
                    >added</span>
                    <span
                        class='ms-auto d-inline-flex me-2'
                        @click.stop
                    >
                        <NavHelpButton help-key='deductive-search-area' />
                    </span>
                    <IconChevronDown
                        class='transition-transform text-white-50'
                        :size='20'
                        stroke='1.5'
                    />
                </div>
            </template>

            <div>
                <div class='d-flex align-items-center flex-wrap gap-2 mb-2'>
                    <span class='small text-muted'>Terrain-aware TARR and Travel Time:</span>
                    <button
                        type='button'
                        class='btn btn-sm btn-outline-primary'
                        @click='openWisarTools'
                    >
                        WiSAR Tools
                    </button>
                </div>
                <p class='text-uppercase text-white-50 small mb-1'>
                    Choose a polygon from the active DataSync
                </p>
                <select
                    v-model='deductiveUid'
                    class='form-select form-select-sm'
                >
                    <option value=''>
                        — select a polygon —
                    </option>
                    <option
                        v-for='p in missionPolygons'
                        :key='p.uid'
                        :value='p.uid'
                    >
                        {{ p.callsign }}
                    </option>
                </select>
                <div
                    v-if='!missionPolygons.length'
                    class='form-text text-muted'
                >
                    No polygons in the active DataSync.
                </div>
                <button
                    class='btn btn-sm mt-2'
                    :class='dataSyncBtn("mgmt")'
                    :disabled='!canAddDeductive || pushing'
                    @click='onAddDeductive'
                >
                    Add to MGMT DataSync
                </button>
            </div>
        </TablerBorder>

        <!-- ROW Segments (optional exclusions; not a required accordion step) -->
        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0 d-flex align-items-center gap-2 w-100'>
                    <span>ROW Segments</span>
                    <span
                        class='ms-auto d-inline-flex'
                        @click.stop
                    >
                        <NavHelpButton help-key='segmenting-search-area' />
                    </span>
                </p>
            </template>

            <p class='form-text mt-0'>
                Register polygons that are outside the search area (Rest of the World).
            </p>
            <label class='form-label'>Select polygons from the active DataSync (multiple)</label>
            <div
                class='border rounded p-2'
                style='max-height: 240px; overflow:auto;'
            >
                <div
                    v-if='loadingFeatures || loadingRowSegments'
                    class='text-muted small'
                >
                    Loading mission polygons…
                </div>
                <div
                    v-else-if='!availableRowPolygons.length'
                    class='text-muted small'
                >
                    No available polygons in the active DataSync.
                </div>
                <label
                    v-for='p in availableRowPolygons'
                    :key='p.uid'
                    class='d-flex gap-2 align-items-center py-1'
                    style='cursor:pointer'
                >
                    <input
                        v-model='rowUids'
                        type='checkbox'
                        :value='p.uid'
                        class='form-check-input'
                    >
                    <span>{{ p.callsign }}</span>
                </label>
            </div>
            <button
                class='btn btn-primary btn-sm mt-2'
                :disabled='!rowUids.length || pushing'
                @click='onAddRowSegments'
            >
                Add {{ rowUids.length }} to ROW
            </button>

            <p class='text-uppercase text-white-50 small mb-1 mt-3'>
                ROW in this search ({{ rowSegmentRows.length }})
            </p>
            <div
                v-if='loadingRowSegments'
                class='text-muted small'
            >
                Loading…
            </div>
            <div
                v-else-if='!rowSegmentRows.length'
                class='text-muted small'
            >
                No ROW polygons registered yet. Select polygons above to add them.
            </div>
            <table
                v-else
                class='table table-sm table-vcenter mb-0'
            >
                <thead>
                    <tr>
                        <th>Polygon</th>
                        <th>Area (mi²)</th>
                        <th class='text-end' />
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for='row in rowSegmentRows'
                        :key='row.uid'
                    >
                        <td>
                            <FeatureCallsignCell
                                :uid='row.uid'
                                :callsign='row.callsign'
                                @fly='onFlyTo(row.uid)'
                            />
                        </td>
                        <td>{{ formatSqMi(areaForUid(row.uid)) }}</td>
                        <td class='text-end'>
                            <button
                                type='button'
                                class='btn btn-sm btn-link text-danger p-0'
                                :disabled='pushing'
                                @click='removeRowSegment(row.uid)'
                            >
                                Remove
                            </button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </TablerBorder>

        <!-- Recall: areas already on DataSync -->
        <TablerBorder
            class='cloudtak-accent text-white mb-3'
            :fill-height='false'
            :shadow='false'
            gap='sm'
        >
            <template #label>
                <p class='text-uppercase text-white-50 small mb-0'>
                    Search Areas on DataSync ({{ sentAreas.length }})
                </p>
            </template>

            <div
                v-if='loadingAreas'
                class='text-muted small'
            >
                Loading…
            </div>
            <div
                v-else-if='!sentAreas.length'
                class='text-muted small'
            >
                No search areas sent yet. Set the IPP to begin.
            </div>
            <table
                v-else
                class='table table-sm table-vcenter mb-0'
            >
                <thead>
                    <tr><th>Area</th><th>Map Object</th><th>Area (mi²)</th><th class='text-end' /></tr>
                </thead>
                <tbody>
                    <template
                        v-for='row in recallRows'
                        :key='row.rowKey'
                    >
                        <tr
                            v-if='row.kind === "section"'
                            class='table-active'
                        >
                            <td
                                colspan='4'
                                class='fw-bold small py-1'
                            >
                                {{ row.label }}
                            </td>
                        </tr>
                        <tr
                            v-else-if='row.kind === "folder"'
                            class='table-light'
                        >
                            <td
                                colspan='4'
                                class='small text-muted py-1 ps-3'
                            >
                                {{ row.label }}
                            </td>
                        </tr>
                        <tr v-else>
                            <td :class='row.indent ? "ps-4" : ""'>
                                {{ row.area.label }}
                            </td>
                            <td>
                                <FeatureCallsignCell
                                    :uid='row.area.uuid'
                                    :callsign='callsignForUid(row.area.uuid, row.area.label)'
                                    @fly='onFlyTo(row.area.uuid)'
                                />
                            </td>
                            <td>{{ formatSqMi(areaForUid(row.area.uuid)) }}</td>
                            <td class='text-end'>
                                <button
                                    type='button'
                                    class='btn btn-sm btn-link text-danger p-0'
                                    :disabled='pushing'
                                    @click='removeArea(row.area)'
                                >
                                    Remove
                                </button>
                            </td>
                        </tr>
                    </template>
                </tbody>
            </table>
        </TablerBorder>

        <!-- shared status -->
        <TablerInlineAlert
            v-if='!activeMission'
            class='mb-2'
            severity='warning'
            title='No Active Mission'
            description='Select one in Open Incident first.'
        />
        <div
            v-else
            class='form-text d-flex flex-wrap align-items-center gap-2 mb-2'
        >
            <span>Active DataSync: <strong>{{ activeMission.name }}</strong></span>
            <button
                type='button'
                class='btn btn-outline-primary btn-sm'
                :disabled='loadingFeatures'
                title='Reload markers and polygons from the active DataSync mission'
                @click='onRefreshFeatures'
            >
                {{ loadingFeatures ? 'Loading…' : 'Refresh map objects' }}
            </button>
        </div>
        <TablerInlineAlert
            v-if='status'
            :severity='statusError ? "danger" : "success"'
            :title='statusError ? "Error" : "Success"'
            :description='status'
        />
    </div>
</template>

<script setup lang='ts'>
import { dataSyncBtn } from '../../../lib/dataSyncStyle.ts';
import { ref, computed, reactive, watch, onMounted } from 'vue';
import { IconPlus, IconX, IconChevronDown, IconLock, IconMapPin, IconEye } from '@tabler/icons-vue';
import ChoiceToggle, { type ChoiceToggleOption } from '../../ChoiceToggle.vue';
import { TablerBorder, TablerInput, TablerEnum, TablerInlineAlert } from '@tak-ps/vue-tabler';
import type { Feature } from '../../../host/types.ts';
import { parseCoordinates } from '../../../lib/coords.ts';
import { circleRing, milesToMeters, MILES_TO_METERS } from '../../../lib/rings.ts';
import { pushPolygonToMission, pushPointToMission, deletePolygonFromMission } from '../../../lib/missionFeatures.ts';
import type { RingStyle } from '../../../lib/missionFeatures.ts';
import { ensureMissionFolder, attachFeaturesToFolder } from '../../../lib/folder.ts';
import { flyToFeature } from '../../../lib/flyToFeature.ts';
import { openWisarTools } from '../../../lib/wisarTools.ts';
import { compareWisarAreas, isWisarAreaKey } from '../../../lib/wisarResults.ts';
import FeatureCallsignCell from '../../FeatureCallsignCell.vue';
import { areaSqMi, formatSqMi } from '../../../lib/geometryArea.ts';
import { loadMissionSchema } from '../../../lib/missionSchema.ts';
import { ringCentroid, ringFromGeometry } from '../../../lib/polygonRing.ts';
import { segmentsFromSchema, type SegmentMap } from '../../../lib/segmentsPersistence.ts';
import { rowSegmentsFromSchema, saveRowSegmentsToMission } from '../../../lib/rowSegmentsPersistence.ts';
import { toDatetimeLocalValue } from '../../../lib/ics234Datetime.ts';
import { useIncident } from '../../../composables/useIncident.ts';
import { usePluginSettings } from '../../../composables/usePluginSettings.ts';
import { loadIncidentSubscription, loadSchemaSubscription, missionAuthToken, schemaMission } from '../../../lib/incidentSubscription.ts';
import { readIppFromSchema, writeIppToSchema } from '../../../lib/ippPersistence.ts';
import { createRegistryStore } from '../../../lib/registryPersistence.ts';
import { currentOpPeriod } from '../../../domain/registry.ts';
import { publishIppToOp } from '../../../lib/opAssignmentPersistence.ts';
import NavHelpButton from '../../NavHelpButton.vue';
import { MPH_TO_KMH, SPEED_PRESETS, convertSpeedText, unitLabel, type SpeedUnit } from '../../../lib/wisarTravelTime.ts';
import { listLogs } from '../../../lib/offline.ts';
import { subjectsFromSchema } from '../../../lib/subjectsPersistence.ts';
import {
    defaultSubject,
    prefillTheoreticalTimes,
    timesForPickedSubject,
    type SubjectTimes,
} from '../../../lib/theoreticalTimes.ts';

const SEARCH_AREA_KEYWORD = 'search-area';
const SEARCH_AREA_FOLDER = 'Search Area';
const ROW_SEGMENTS_FOLDER = 'ROW Segments';
const IPP_KEY = 'ipp';
const IPP_ICON = '83198b4872a8c34eb9c549da8a4de5a28f07821185b39a2277948f66c24ac17a/Wildfire/Fire Origin.png';
const LPB_RING_STYLE: RingStyle = {
    stroke: '#ff0000',
    fillOpacity: 0,
    strokeWidth: 2,
    strokeStyle: 'dotted',
};
const AZ_LPB_SOURCE = 'AZ';
const MAX_CUSTOM_RANGES = 4;
/** IPP Type as buttons, styled like Incident Type (#47). */
const IPP_TYPE_OPTIONS: ChoiceToggleOption[] = [
    { value: 'LKP', label: 'LKP — Last Known Position', tone: 'azure', icon: IconMapPin },
    { value: 'PLS', label: 'PLS — Point Last Seen', tone: 'azure', icon: IconEye },
];

type LpbDistanceUnit = 'mi' | 'me';

interface CustomLpbRange {
    label: string;
    distance: number | null;
    unit: LpbDistanceUnit;
}

function emptyCustomRange(): CustomLpbRange {
    return { label: '', distance: null, unit: 'mi' };
}

interface MissionFeatureRef {
    uid: string;
    callsign: string;
    coords?: [number, number];
    areaSqMi?: number;
    onCommonMap?: boolean;
    geometry?: Feature['geometry'];
}

interface RowSegmentRow {
    uid: string;
    callsign: string;
    created: string;
}

/** A search area recalled from a DataSync log entry. */
interface SentArea {
    key: string;       // stable identity, e.g. 'theoretical', 'lpb:m5k2x:A'
    label: string;     // callsign / display text
    uuid: string;      // CoT uuid of the referenced feature (entryUid)
    logId: string;     // mission-log entry id
    created: string;
    folder?: string;   // LPB mission folder name from keywords folder:…
    coords?: [number, number]; // IPP [lng, lat] from lat:/lng: keywords
    /** WiSAR rings: the DataSync the ring was posted to (keyword datasync:…; older entries = MGMT). */
    datasync?: 'active' | 'mgmt';
}

type RecallRow =
    | { kind: 'section'; rowKey: string; label: string }
    | { kind: 'folder'; rowKey: string; label: string }
    | { kind: 'area'; rowKey: string; area: SentArea; indent?: boolean };

/** The mission-log wrapper, widened to carry the patched `entryUid` field. */
interface LogWriteBody {
    dtg?: string;
    content: string;
    keywords?: string[];
    entryUid?: string;
}
interface LogApi {
    create(body: LogWriteBody): Promise<{ id: string }>;
    update(logid: string, body: LogWriteBody): Promise<{ id: string }>;
    delete(logid: string): Promise<void>;
}

const { activeMission, requireActiveMission } = useIncident();
const { lpbTable, lpbIsCustom } = usePluginSettings();

const ippInput = ref('');
const ipp = computed(() => parseCoordinates(ippInput.value));

const ippType = ref<'LKP' | 'PLS'>('LKP');
const ippTypeChoice = computed({
    get(): string {
        return ippType.value;
    },
    set(value: string): void {
        ippType.value = value === 'PLS' ? 'PLS' : 'LKP';
    },
});
const selectedObjectUid = ref('');
const missionMarkers = ref<MissionFeatureRef[]>([]);
const missionPolygons = ref<MissionFeatureRef[]>([]);
const loadingFeatures = ref(false);
const settingIpp = ref(false);
const ippPromptDismissed = ref(false);
/** Schema IPP [lng, lat] — fallback when the CoT list has not loaded yet. */
const schemaIppCoords = ref<[number, number] | null>(null);

const subjectiveUid = ref('');
const deductiveUid = ref('');
const rowUids = ref<string[]>([]);
const rowSegments = ref<SegmentMap>({});
const searchSegments = ref<SegmentMap>({});
const rowContentHash = ref<string | undefined>();
const loadingRowSegments = ref(false);

const categories = computed(() => lpbTable.value.map((t) => t.category));
const category = ref('');

watch(categories, (cats) => {
    if (!cats.length) {
        category.value = '';
        return;
    }
    if (!cats.includes(category.value)) {
        category.value = cats[0];
    }
}, { immediate: true });

const showCustomSource = ref(false);
const customSource = ref('');
const customCategory = ref('');
const customRanges = ref<CustomLpbRange[]>([emptyCustomRange()]);

const QUARTILE_COLORS = { A: '#ff0000', B: '#ff0000', C: '#ff0000', D: '#ff0000' };

const quartiles = reactive([
    { key: 'A', pct: '25%', miField: 'qAmi', color: QUARTILE_COLORS.A, miles: 0, selected: true },
    { key: 'B', pct: '50%', miField: 'qBmi', color: QUARTILE_COLORS.B, miles: 0, selected: true },
    { key: 'C', pct: '75%', miField: 'qCmi', color: QUARTILE_COLORS.C, miles: 0, selected: false },
    { key: 'D', pct: '90%', miField: 'qDmi', color: QUARTILE_COLORS.D, miles: 0, selected: false },
]);

function refreshQuartiles(): void {
    const entry = lpbTable.value.find((t) => t.category === category.value);
    if (!entry) return;
    for (const q of quartiles) {
        q.miles = (entry as unknown as Record<string, number>)[q.miField] ?? 0;
    }
}
watch(category, refreshQuartiles, { immediate: true });
watch(lpbTable, refreshQuartiles);

const selectedAzlpb = computed(() =>
    lpbTable.value.find((t) => t.category === category.value),
);
const selectedCases = computed(() => selectedAzlpb.value?.cases ?? 0);
const casesPillClass = computed(() => {
    const n = selectedCases.value;
    if (n < 10) return 'bg-danger text-white';
    if (n < 50) return 'bg-warning text-white';
    return 'bg-success text-white';
});

function openCustomSource(): void {
    showCustomSource.value = true;
    if (!customRanges.value.length) customRanges.value = [emptyCustomRange()];
}

function closeCustomSource(): void {
    showCustomSource.value = false;
    customSource.value = '';
    customCategory.value = '';
    customRanges.value = [emptyCustomRange()];
}

function addCustomRange(): void {
    if (customRanges.value.length >= MAX_CUSTOM_RANGES) return;
    customRanges.value.push(emptyCustomRange());
}

function removeCustomRange(index: number): void {
    if (customRanges.value.length <= 1) return;
    customRanges.value.splice(index, 1);
}

function distanceToMiles(distance: number, unit: LpbDistanceUnit): number {
    return unit === 'mi' ? distance : distance / MILES_TO_METERS;
}

/** Valid custom ranges ready to push (label + positive distance). */
const validCustomRanges = computed(() =>
    customRanges.value
        .map((row) => {
            const label = row.label.trim();
            const dist = typeof row.distance === 'number' ? row.distance : NaN;
            if (!label || !Number.isFinite(dist) || dist <= 0) return null;
            return { label, miles: distanceToMiles(dist, row.unit) };
        })
        .filter((r): r is { label: string; miles: number } => r !== null),
);

// Theoretical
const timeMissing = ref('');
const timeReportedMissing = ref('');
/** Subjects with times entered in Subject Information, for the Theoretical card (#68). */
const subjectOptions = ref<SubjectTimes[]>([]);
const pickedSubjectId = ref('');
const cadCallCreated = ref('');
function onPickSubject(): void {
    const subject = subjectOptions.value.find((s) => s.id === pickedSubjectId.value);
    if (!subject) return;
    const times = timesForPickedSubject(subject, cadCallCreated.value);
    timeMissing.value = times.missing;
    timeReportedMissing.value = times.reported;
}
/** 'times' = Time Reported Missing − Time Missing; 'duration' = hours/minutes typed in. */
const elapsedMode = ref<'times' | 'duration'>('times');
const durationHours = ref('');
const durationMinutes = ref('');
const SPEED_UNITS: SpeedUnit[] = ['mph', 'kmh'];
const speedText = ref('');
const speedUnit = ref<SpeedUnit>('mph');
const travelSpeedMph = computed(() => {
    const n = Number(speedText.value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return speedUnit.value === 'kmh' ? n / MPH_TO_KMH : n;
});
function setSpeedUnit(next: SpeedUnit): void {
    speedText.value = convertSpeedText(String(speedText.value ?? ''), speedUnit.value, next);
    speedUnit.value = next;
}
function applySpeedPreset(mph: number): void {
    speedUnit.value = 'mph';
    speedText.value = mph.toFixed(1);
}
const elapsedHours = computed(() => {
    if (elapsedMode.value === 'duration') {
        const h = Number(durationHours.value || 0);
        const m = Number(durationMinutes.value || 0);
        if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0) return 0;
        return h + m / 60;
    }
    if (!timeMissing.value || !timeReportedMissing.value) return 0;
    const reported = new Date(timeReportedMissing.value).getTime();
    const missing = new Date(timeMissing.value).getTime();
    if (!Number.isFinite(reported) || !Number.isFinite(missing)) return 0;
    const ms = reported - missing;
    return ms > 0 ? ms / 3_600_000 : 0;
});
const theoreticalMiles = computed(() =>
    elapsedHours.value > 0 && travelSpeedMph.value > 0 ? elapsedHours.value * travelSpeedMph.value : 0
);

const pushing = ref(false);
const status = ref('');
const statusError = ref(false);

const sentAreas = ref<SentArea[]>([]);
const loadingAreas = ref(false);
/** IPP [lng, lat] captured when Set IPP succeeds — survives feature-list races. */
const ippCoordsCache = ref<[number, number] | null>(null);

type LoadedSub = Awaited<ReturnType<typeof loadIncidentSubscription>>;

/**
 * Search Transition artifacts are planning products: polygons and area logs
 * live on the MGMT sync (Sworn-only). Only the IPP point marker and the
 * "choose DataSync object" list use the common (field-visible) sync.
 */
async function loadSub(): Promise<LoadedSub> {
    return loadSchemaSubscription(activeMission.value!);
}

async function loadCommonSub(): Promise<LoadedSub> {
    return loadIncidentSubscription(activeMission.value!);
}

/** Mission target for planning polygons (MGMT sync when present). */
function planningTarget(): { guid: string; missionToken?: string } {
    const target = schemaMission(activeMission.value!);
    return { guid: target.guid, missionToken: target.missionToken };
}

// ---- Sequential accordion state -------------------------------------------

const STEPS = ['ipp', 'theoretical', 'statistical', 'subjective', 'deductive'] as const;
type StepKey = typeof STEPS[number];

const expanded = ref<StepKey | ''>('ipp');

const stepDone = computed(() => ({
    ipp: sentAreas.value.some((a) => a.key === IPP_KEY),
    theoretical: sentAreas.value.some((a) => a.key === 'theoretical'),
    statistical: sentAreas.value.some((a) => a.key.startsWith('lpb:')),
    subjective: sentAreas.value.some((a) => a.key === 'subjective'),
    deductive: sentAreas.value.some((a) => a.key === 'deductive'),
}));

/** Index of the current (first not-yet-done) step; === STEPS.length when all done. */
const currentIndex = computed(() => {
    for (let i = 0; i < STEPS.length; i++) {
        if (!stepDone.value[STEPS[i]]) return i;
    }
    return STEPS.length;
});

/** A step can be opened only once every step before it is done (i.e. it is the
 * current step or an already-completed one). */
function openable(index: number): boolean {
    return index <= currentIndex.value;
}

function toggle(key: StepKey, index: number): void {
    if (!openable(index)) return;
    expanded.value = expanded.value === key ? '' : key;
}

/**
 * Open the first not-yet-completed step — i.e. resume where the operator left
 * off based on what's already on DataSync. Called after every list load (mount,
 * mission switch, and after each push/remove), so reopening the tab picks up at
 * the right step (e.g. Subjective present → opens Deductive).
 */
function resumeToCurrentStep(): void {
    const idx = currentIndex.value;
    expanded.value = idx < STEPS.length ? STEPS[idx] : '';
}

// ---- Mission data loading --------------------------------------------------

/** Read the mission log and recover which search areas have already been pushed. */
async function loadAreas(sub?: LoadedSub): Promise<void> {
    if (!activeMission.value) {
        sentAreas.value = [];
        timeReportedMissing.value = '';
        ippCoordsCache.value = null;
        schemaIppCoords.value = null;
        rowSegments.value = {};
        searchSegments.value = {};
        rowContentHash.value = undefined;
        return;
    }
    loadingAreas.value = true;
    try {
        const s = sub ?? await loadSub();
        const logs = await listLogs(s);
        const kw = (keywords: string[] | undefined, prefix: string): string => {
            const t = keywords?.find((k) => k.startsWith(prefix));
            return t ? t.slice(prefix.length) : '';
        };
        const byKey = new Map<string, SentArea>();
        for (const log of logs) {
            if (!log.keywords?.includes(SEARCH_AREA_KEYWORD)) continue;
            const key = kw(log.keywords, 'area:');
            const uuid = kw(log.keywords, 'uid:');
            const folder = kw(log.keywords, 'folder:') || undefined;
            const datasync = kw(log.keywords, 'datasync:') === 'active' ? 'active' as const : undefined;
            const lat = Number(kw(log.keywords, 'lat:'));
            const lng = Number(kw(log.keywords, 'lng:'));
            const coords: [number, number] | undefined =
                Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : undefined;
            // Segments moved to mission_schema.json; skip legacy segment logs here.
            if (!key || !uuid || key.startsWith('segment:')) continue;
            const created = log.created || log.dtg || '';
            const prev = byKey.get(key);
            if (!prev || Date.parse(created) >= Date.parse(prev.created)) {
                byKey.set(key, {
                    key,
                    label: log.content || key,
                    uuid,
                    logId: String(log.id),
                    created,
                    folder,
                    coords,
                    datasync,
                });
            }
        }
        sentAreas.value = [...byKey.values()].sort((a, b) => rank(a.key) - rank(b.key) || a.key.localeCompare(b.key));
        await loadSchemaPrefills();
        resumeToCurrentStep();
    } catch (err) {
        statusError.value = true;
        status.value = `Could not load search areas: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
        loadingAreas.value = false;
    }
}

/** Prefill the Theoretical times and IPP from mission_schema.json. */
async function loadSchemaPrefills(): Promise<void> {
    loadingRowSegments.value = true;
    try {
        const schemaSub = await loadSchemaSubscription(activeMission.value!);
        const { schema, contentHash } = await loadMissionSchema(schemaSub);
        rowSegments.value = rowSegmentsFromSchema(schema);
        searchSegments.value = segmentsFromSchema(schema);
        rowContentHash.value = contentHash;
        // Time Missing and Time Reported Missing start from Subject Information (#68),
        // the CAD call time being the fallback for the reported time. A field that
        // already has a value is left alone, so a reload never undoes the operator's edit.
        cadCallCreated.value = toDatetimeLocalInput(schema.cad_data?.call_timestamps?.call_created?.trim() ?? '');
        subjectOptions.value = subjectsFromSchema(schema).map((f) => ({
            id: f.subjectCaseID,
            label: f.subjectName.trim() ? `${f.subjectCaseID} — ${f.subjectName.trim()}` : `Subject ${f.subjectCaseID}`,
            wentMissing: toDatetimeLocalInput(f.subjectTimeWentMissing),
            reportedMissing: toDatetimeLocalInput(f.subjectTimeReportedMissing),
        }));
        const subject = subjectOptions.value.find((s) => s.id === pickedSubjectId.value)
            ?? defaultSubject(subjectOptions.value);
        pickedSubjectId.value = subject?.id ?? '';
        const times = prefillTheoreticalTimes(
            { missing: timeMissing.value, reported: timeReportedMissing.value },
            subject,
            cadCallCreated.value,
        );
        timeMissing.value = times.missing;
        timeReportedMissing.value = times.reported;
        const stored = readIppFromSchema(schema);
        if (stored) {
            schemaIppCoords.value = [stored.lng, stored.lat];
            ippType.value = stored.type;
            if (!stepDone.value.ipp && !ippInput.value.trim() && !selectedObjectUid.value) {
                ippInput.value = `${stored.lat.toFixed(5)}, ${stored.lng.toFixed(5)}`;
            }
        } else {
            schemaIppCoords.value = null;
        }
    } catch {
        rowSegments.value = {};
        searchSegments.value = {};
        rowContentHash.value = undefined;
        // Schema may be missing on new missions; leave the fields as-is.
    } finally {
        loadingRowSegments.value = false;
    }
}

/** Normalize ISO / datetime-local strings for `<input type="datetime-local">`. */
function toDatetimeLocalInput(value: string): string {
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed) && !/Z|[+-]\d{2}:\d{2}$/.test(trimmed)) {
        return trimmed.slice(0, 16);
    }
    const ms = Date.parse(trimmed);
    if (Number.isNaN(ms)) return '';
    return toDatetimeLocalValue(new Date(ms));
}

/** Logical ordering of recall-card rows. */
function rank(key: string): number {
    if (key === IPP_KEY) return 0;
    if (key === 'theoretical') return 1;
    if (key.startsWith('lpb:')) return 2;
    if (key === 'subjective') return 3;
    if (key === 'deductive') return 4;
    if (isWisarAreaKey(key)) return 5;
    return 9;
}

/** Grouped recall table: IPP/Theoretical, Statistical (by folder), Subjective, Deductive. */
const recallRows = computed((): RecallRow[] => {
    const areas = sentAreas.value;
    const rows: RecallRow[] = [];

    const ipp = areas.find((a) => a.key === IPP_KEY);
    if (ipp) rows.push({ kind: 'area', rowKey: ipp.key, area: ipp });

    const theoretical = areas.find((a) => a.key === 'theoretical');
    if (theoretical) rows.push({ kind: 'area', rowKey: theoretical.key, area: theoretical });

    const lpbAreas = areas
        .filter((a) => a.key.startsWith('lpb:'))
        .sort((a, b) => (a.folder || 'Unfiled').localeCompare(b.folder || 'Unfiled')
            || a.key.localeCompare(b.key));

    if (lpbAreas.length) {
        rows.push({ kind: 'section', rowKey: 'section:statistical', label: 'Statistical' });
        const byFolder = new Map<string, SentArea[]>();
        for (const a of lpbAreas) {
            const name = a.folder || 'Unfiled';
            const list = byFolder.get(name) ?? [];
            list.push(a);
            byFolder.set(name, list);
        }
        for (const [folderName, rings] of byFolder) {
            rows.push({ kind: 'folder', rowKey: `folder:${folderName}`, label: folderName });
            for (const a of rings) {
                rows.push({ kind: 'area', rowKey: a.key, area: a, indent: true });
            }
        }
    }

    const subjective = areas.find((a) => a.key === 'subjective');
    if (subjective) rows.push({ kind: 'area', rowKey: subjective.key, area: subjective });

    const deductive = areas.find((a) => a.key === 'deductive');
    if (deductive) rows.push({ kind: 'area', rowKey: deductive.key, area: deductive });

    // Rings sent from WiSAR (Physical – WiSAR card / WiSAR Tools), by folder.
    const wisarAreas = areas.filter((a) => isWisarAreaKey(a.key)).sort(compareWisarAreas);
    if (wisarAreas.length) {
        rows.push({ kind: 'section', rowKey: 'section:wisar', label: 'WiSAR' });
        let current = '';
        for (const a of wisarAreas) {
            const name = a.folder || 'Unfiled';
            if (name !== current) {
                rows.push({ kind: 'folder', rowKey: `wisar-folder:${name}`, label: name });
                current = name;
            }
            rows.push({ kind: 'area', rowKey: a.key, area: a, indent: true });
        }
    }

    // Any unexpected keys (keep visible)
    const known = new Set(rows.filter((r): r is Extract<RecallRow, { kind: 'area' }> => r.kind === 'area').map((r) => r.area.key));
    for (const a of areas) {
        if (known.has(a.key)) continue;
        rows.push({ kind: 'area', rowKey: a.key, area: a });
    }

    return rows;
});

/** Load point markers and polygons from the common map and MGMT planning sync. */
async function loadFeatures(): Promise<void> {
    if (!activeMission.value) {
        missionMarkers.value = [];
        missionPolygons.value = [];
        return;
    }
    loadingFeatures.value = true;
    try {
        const commonFeats = await listMissionFeatures(loadCommonSub);
        const planningFeats = activeMission.value.mgmt
            ? await listMissionFeatures(loadSub)
            : [];
        const pointFeats = mergeFeaturesByUid(commonFeats, planningFeats);
        missionMarkers.value = pointFeats.filter(isPointFeature).map(toFeatureRef);
        const planningPolys = planningFeats.filter(isPolygonFeature).map((f) => toPolygonRef(f, false));
        const seen = new Set(planningPolys.map((p) => p.uid));
        const commonPolys = commonFeats
            .filter(isPolygonFeature)
            .map((f) => toPolygonRef(f, true))
            .filter((p) => !seen.has(p.uid));
        missionPolygons.value = [...planningPolys, ...commonPolys];
    } catch {
        missionMarkers.value = [];
        missionPolygons.value = [];
    } finally {
        loadingFeatures.value = false;
    }
}

async function listMissionFeatures(loader: () => Promise<LoadedSub>): Promise<Feature[]> {
    try {
        const s = await loader();
        return await s.feature.list({ refresh: true }) as Feature[];
    } catch {
        return [];
    }
}

function mergeFeaturesByUid(...lists: Feature[][]): Feature[] {
    const seen = new Set<string>();
    const out: Feature[] = [];
    for (const list of lists) {
        for (const f of list) {
            const id = String(f.id);
            if (seen.has(id)) continue;
            seen.add(id);
            out.push(f);
        }
    }
    return out;
}

function isPointFeature(f: Feature): boolean {
    return (f.geometry as { type?: string } | undefined)?.type === 'Point';
}

function isPolygonFeature(f: Feature): boolean {
    const t = (f.geometry as { type?: string } | undefined)?.type;
    return t === 'Polygon' || t === 'MultiPolygon';
}

function pointCoordsFromFeature(f: { geometry?: unknown; properties?: unknown }): [number, number] | undefined {
    const geom = (f.geometry ?? {}) as { type?: string; coordinates?: unknown };
    if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
        const lng = Number(geom.coordinates[0]);
        const lat = Number(geom.coordinates[1]);
        if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat];
    }
    const center = (f.properties as { center?: unknown } | undefined)?.center;
    if (Array.isArray(center) && center.length >= 2) {
        const lng = Number(center[0]);
        const lat = Number(center[1]);
        if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat];
    }
    return undefined;
}

function toFeatureRef(f: Feature): MissionFeatureRef {
    const props = (f.properties ?? {}) as { callsign?: string };
    return {
        uid: String(f.id),
        callsign: props.callsign || String(f.id),
        coords: pointCoordsFromFeature(f),
        areaSqMi: areaSqMi(f.geometry),
    };
}

function toPolygonRef(f: Feature, onCommonMap: boolean): MissionFeatureRef {
    return {
        ...toFeatureRef(f),
        onCommonMap,
        geometry: f.geometry,
    };
}

onMounted(() => { void loadAreas(); void loadFeatures(); });
watch(() => activeMission.value?.guid, () => {
    ippCoordsCache.value = null;
    schemaIppCoords.value = null;
    ippInput.value = '';
    selectedObjectUid.value = '';
    ippPromptDismissed.value = false;
    rowUids.value = [];
    deductiveUid.value = '';
    subjectiveUid.value = '';
    void loadAreas();
    void loadFeatures();
});

async function onRefreshFeatures(): Promise<void> {
    if (!requireActiveMission()) return;
    await refreshFeatures();
}

async function refreshFeatures(): Promise<void> {
    if (!activeMission.value) return;
    status.value = '';
    statusError.value = false;
    await loadFeatures();
}

/** Prefer the live feature callsign; fall back to the log label when not loaded. */
function callsignForUid(uid: string, fallback: string): string {
    const match = missionMarkers.value.find((m) => m.uid === uid)
        ?? missionPolygons.value.find((p) => p.uid === uid);
    return match?.callsign ?? fallback;
}

/** Polygon area in mi² for a sent area's feature; undefined for points (IPP) or unloaded features. */
function areaForUid(uid: string): number | undefined {
    return missionPolygons.value.find((p) => p.uid === uid)?.areaSqMi;
}

/** Recenter the main map on a sent area's CoT feature (works from the popout too). */
async function onFlyTo(uid: string): Promise<void> {
    const found = await flyToFeature(uid);
    if (!found) {
        status.value = 'Feature is not on the map yet — try "Refresh map objects".';
        statusError.value = true;
    }
}

// ---- IPP -------------------------------------------------------------------

const canSetIpp = computed(
    () => !!ipp.value || !!selectedObjectUid.value,
);

const showIppPrompt = computed(() => {
    if (ippPromptDismissed.value || stepDone.value.ipp || settingIpp.value) return false;
    if (selectedObjectUid.value) return false;
    return !!ipp.value;
});

/** Center for ring math: selected object, typed coordinates, or recalled IPP marker. */
const ippCenter = computed<[number, number] | null>(() => {
    const asTuple = (coords: [number, number]): [number, number] => [coords[0], coords[1]];

    if (selectedObjectUid.value) {
        const selected = missionMarkers.value.find((m) => m.uid === selectedObjectUid.value);
        if (selected?.coords) return asTuple(selected.coords);
    }
    if (ipp.value && !selectedObjectUid.value) return [ipp.value.lng, ipp.value.lat];
    const ippArea = sentAreas.value.find((a) => a.key === IPP_KEY);
    if (ippArea?.coords) return asTuple(ippArea.coords);
    if (ippCoordsCache.value) return asTuple(ippCoordsCache.value);
    if (ippArea) {
        const marker = missionMarkers.value.find((m) => m.uid === ippArea.uuid);
        if (marker?.coords) return asTuple(marker.coords);
    }
    if (schemaIppCoords.value) return asTuple(schemaIppCoords.value);
    if (ipp.value) return [ipp.value.lng, ipp.value.lat];
    return null;
});

/** Upsert a log entry that references an existing CoT feature (no feature created). */
async function writeAreaLog(
    sub: LoadedSub,
    key: string,
    content: string,
    uuid: string,
    opts?: { folder?: string; coords?: [number, number] },
): Promise<void> {
    const existing = sentAreas.value.find((a) => a.key === key);
    const log = sub.log as unknown as LogApi;
    const keywords = [SEARCH_AREA_KEYWORD, `area:${key}`, `uid:${uuid}`];
    if (opts?.folder) keywords.push(`folder:${opts.folder}`);
    if (opts?.coords) {
        keywords.push(`lng:${opts.coords[0]}`, `lat:${opts.coords[1]}`);
    }
    const body: LogWriteBody = {
        dtg: new Date().toISOString(),
        content,
        keywords,
        entryUid: uuid,
    };
    if (existing?.logId) await log.update(existing.logId, body);
    else await log.create(body);
}

/** Persist IPP coords to mission_schema.json and copy to the current OP when open. */
async function persistIppToSchemaAndOp(coords: [number, number]): Promise<string> {
    const mission = activeMission.value;
    if (!mission) return '';
    const record = { lat: coords[1], lng: coords[0], type: ippType.value };
    let note = '';
    try {
        await writeIppToSchema(mission, record);
        schemaIppCoords.value = coords;
    } catch (err) {
        note += ` Schema save failed: ${err instanceof Error ? err.message : String(err)}.`;
    }
    try {
        const registry = await createRegistryStore(mission).load();
        const op = currentOpPeriod(registry);
        if (op) {
            const uid = await publishIppToOp(mission, op);
            note += uid ? ` Published to ${op.name}.` : '';
        }
    } catch (err) {
        note += ` OP publish failed: ${err instanceof Error ? err.message : String(err)}.`;
    }
    return note;
}

async function onSetIpp(): Promise<void> {
    if (!requireActiveMission()) return;
    await setIpp();
}

async function setIpp(): Promise<void> {
    if (!activeMission.value || (!ipp.value && !selectedObjectUid.value)) return;
    settingIpp.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const label = `IPP-${ippType.value}`;
        const existing = sentAreas.value.find((a) => a.key === IPP_KEY);

        let uuid: string;
        let coords: [number, number] | undefined;
        if (selectedObjectUid.value) {
            uuid = selectedObjectUid.value;
            coords = missionMarkers.value.find((m) => m.uid === uuid)?.coords;
        } else {
            coords = [ipp.value!.lng, ipp.value!.lat];
            uuid = await pushPointToMission({
                missionGuid: activeMission.value.guid,
                missionToken: missionAuthToken(activeMission.value),
                callsign: label,
                point: coords,
                type: 'a-f-G',
                icon: IPP_ICON,
                id: existing?.uuid,
            });
        }

        await writeAreaLog(sub, IPP_KEY, label, uuid, coords ? { coords } : undefined);
        if (coords) ippCoordsCache.value = coords;
        const extra = coords ? await persistIppToSchemaAndOp(coords) : '';
        ippPromptDismissed.value = true;
        await Promise.all([loadAreas(sub), loadFeatures()]);
        status.value = `Set ${label} on ${activeMission.value.name}.${extra}`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        settingIpp.value = false;
    }
}

// ---- Theoretical & Statistical (rings around the IPP) ----------------------

const canPushLpb = computed(() => {
    if (!ippCenter.value) return false;
    return quartiles.some((q) => q.selected);
});
const canPushCustomLpb = computed(() => {
    if (!ippCenter.value) return false;
    if (!customSource.value.trim() || !customCategory.value.trim()) return false;
    return validCustomRanges.value.length > 0;
});
const canPushTheoretical = computed(() => !!ippCenter.value && theoreticalMiles.value > 0);
const theoreticalBlockReason = computed(() => {
    if (canPushTheoretical.value) return '';
    if (!ippCenter.value && stepDone.value.ipp) {
        return 'IPP is set but its coordinates are not on the map yet — re-set the IPP or Refresh map objects.';
    }
    if (elapsedMode.value === 'times' && timeMissing.value && timeReportedMissing.value && elapsedHours.value <= 0) {
        return 'Time Missing must be before Time Reported Missing.';
    }
    return '';
});

/** Push (or update) a ring feature AND its referencing log entry. */
async function upsertRing(
    sub: LoadedSub,
    key: string,
    miles: number,
    label: string,
    style: RingStyle,
    folderUid?: string,
): Promise<string> {
    const center = ippCenter.value;
    if (!center) throw new Error('No IPP center set.');
    const ring = circleRing(center[0], center[1], milesToMeters(miles));
    const existing = sentAreas.value.find((a) => a.key === key);

    const planning = planningTarget();
    const uuid = await pushPolygonToMission({
        missionGuid: planning.guid,
        missionToken: planning.missionToken,
        callsign: label,
        ring,
        center,
        style,
        id: existing?.uuid,
        folderUid,
    });

    await writeAreaLog(sub, key, label, uuid);
    return uuid;
}

/** Always insert a new LPB ring CoT (never reuse prior uuid/key). */
async function insertLpbRing(
    sub: LoadedSub,
    key: string,
    miles: number,
    label: string,
    folderName: string,
    folderUid?: string,
): Promise<string> {
    const center = ippCenter.value;
    if (!center) throw new Error('No IPP center set.');
    const ring = circleRing(center[0], center[1], milesToMeters(miles));

    const planning = planningTarget();
    const uuid = await pushPolygonToMission({
        missionGuid: planning.guid,
        missionToken: planning.missionToken,
        callsign: label,
        ring,
        center,
        style: LPB_RING_STYLE,
        folderUid,
    });

    await writeAreaLog(sub, key, label, uuid, { folder: folderName });
    return uuid;
}

async function onPushTheoretical(): Promise<void> {
    if (!requireActiveMission()) return;
    await pushTheoretical();
}

async function pushTheoretical(): Promise<void> {
    if (!ippCenter.value || !activeMission.value) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        let folderUid: string | undefined;
        try {
            const folder = await ensureMissionFolder(sub, SEARCH_AREA_FOLDER);
            folderUid = folder.uid;
        } catch (folderErr) {
            console.warn(folderErr);
        }
        const uuid = await upsertRing(sub, 'theoretical', theoreticalMiles.value, `Theoretical ${theoreticalMiles.value.toFixed(1)}mi`, {
            stroke: '#ff9900',
            fillOpacity: 0.1,
        }, folderUid);
        // Backup filing in case dest.path was ignored on ingest; best-effort only.
        if (folderUid) {
            try {
                await attachFeaturesToFolder(sub, folderUid, [uuid]);
            } catch (attachErr) {
                console.warn(attachErr);
            }
        }
        await loadAreas(sub);
        status.value = `Saved theoretical ring (${theoreticalMiles.value.toFixed(1)} mi) to the MGMT DataSync${folderUid ? ` (${SEARCH_AREA_FOLDER})` : ''}.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

async function onPushLpb(): Promise<void> {
    if (!requireActiveMission()) return;
    await pushLpb();
}

async function onPushCustomLpb(): Promise<void> {
    if (!requireActiveMission()) return;
    await pushCustomLpb();
}

/** Mission folder name: "LPB {category} - {source}". */
function lpbFolderName(categoryName: string, source: string): string {
    return `LPB ${categoryName} - ${source}`;
}

/** Ring callsign: "{label} {category} {source}". */
function lpbRingCallsign(label: string, categoryName: string, source: string): string {
    return `${label} ${categoryName} ${source}`;
}

/** Names already used by LPB folders (layers + recalled log keywords). */
async function takenLpbFolderNames(sub: LoadedSub): Promise<Set<string>> {
    const taken = new Set<string>();
    for (const a of sentAreas.value) {
        if (a.folder) taken.add(a.folder);
    }
    try {
        const layers = await sub.layer.list();
        for (const layer of layers) {
            if (layer.name) taken.add(layer.name);
        }
    } catch {
        // Local layer cache may be empty; log-derived names still apply.
    }
    return taken;
}

/** Next free folder name: base, base (2), base (3), … */
async function uniqueLpbFolderName(sub: LoadedSub, base: string): Promise<string> {
    const taken = await takenLpbFolderNames(sub);
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base} (${n})`)) n += 1;
    return `${base} (${n})`;
}

async function pushLpb(): Promise<void> {
    if (!ippCenter.value || !activeMission.value) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const cat = category.value;
        const pushId = Date.now().toString(36);
        const folderName = await uniqueLpbFolderName(sub, lpbFolderName(cat, AZ_LPB_SOURCE));
        let folderUid: string | undefined;
        try {
            const folder = await ensureMissionFolder(sub, folderName);
            folderUid = folder.uid;
        } catch (folderErr) {
            console.warn(folderErr);
        }
        const postedUids: string[] = [];
        for (const q of quartiles) {
            if (!q.selected) continue;
            postedUids.push(await insertLpbRing(
                sub,
                `lpb:${pushId}:${q.key}`,
                q.miles,
                lpbRingCallsign(q.pct, cat, AZ_LPB_SOURCE),
                folderName,
                folderUid,
            ));
        }
        if (folderUid) {
            try {
                await attachFeaturesToFolder(sub, folderUid, postedUids);
            } catch (attachErr) {
                console.warn(attachErr);
            }
        }
        await loadAreas(sub);
        const n = postedUids.length;
        status.value = `Saved ${n} LPB ring${n === 1 ? '' : 's'} to ${activeMission.value.name}${folderUid ? ` (${folderName})` : ''}.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

async function pushCustomLpb(): Promise<void> {
    if (!ippCenter.value || !activeMission.value) return;
    const source = customSource.value.trim();
    const cat = customCategory.value.trim();
    const ranges = validCustomRanges.value;
    if (!source || !cat || !ranges.length) return;

    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const pushId = Date.now().toString(36);
        const folderName = await uniqueLpbFolderName(sub, lpbFolderName(cat, source));
        let folderUid: string | undefined;
        try {
            const folder = await ensureMissionFolder(sub, folderName);
            folderUid = folder.uid;
        } catch (folderErr) {
            console.warn(folderErr);
        }
        const postedUids: string[] = [];
        for (let i = 0; i < ranges.length; i++) {
            const row = ranges[i];
            postedUids.push(await insertLpbRing(
                sub,
                `lpb:${pushId}:${i}`,
                row.miles,
                lpbRingCallsign(row.label, cat, source),
                folderName,
                folderUid,
            ));
        }
        if (folderUid) {
            try {
                await attachFeaturesToFolder(sub, folderUid, postedUids);
            } catch (attachErr) {
                console.warn(attachErr);
            }
        }
        await loadAreas(sub);
        const n = postedUids.length;
        status.value = `Saved ${n} LPB ring${n === 1 ? '' : 's'} to ${activeMission.value.name}${folderUid ? ` (${folderName})` : ''}.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

// ---- Subjective (reference existing mission polygons) ---------------------

const canAddSubjective = computed(() => !!subjectiveUid.value);

async function onAddSubjective(): Promise<void> {
    if (!requireActiveMission()) return;
    await addSubjective();
}

async function addSubjective(): Promise<void> {
    if (!activeMission.value || !subjectiveUid.value) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const poly = missionPolygons.value.find((p) => p.uid === subjectiveUid.value);
        const label = `Subjective: ${poly?.callsign ?? subjectiveUid.value}`;
        await writeAreaLog(sub, 'subjective', label, subjectiveUid.value);
        // The polygon already exists in the mission, so a direct attach files it
        // into the folder immediately (same as Mission → Layers drag-drop).
        try {
            const folder = await ensureMissionFolder(sub, SEARCH_AREA_FOLDER);
            await sub.layer.attachFeatures(folder.uid, [subjectiveUid.value]);
        } catch (attachErr) {
            // Log entry is authoritative; polygon may stay where it was.
            console.warn('Failed to file subjective polygon into Search Area folder', attachErr);
        }
        await loadAreas(sub);
        status.value = `Saved subjective search area to the MGMT DataSync.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

// ---- Deductive (reference existing mission polygons, same as Subjective) ---

const canAddDeductive = computed(() => !!deductiveUid.value);

async function onAddDeductive(): Promise<void> {
    if (!requireActiveMission()) return;
    await addDeductive();
}

async function addDeductive(): Promise<void> {
    if (!activeMission.value || !deductiveUid.value) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const poly = missionPolygons.value.find((p) => p.uid === deductiveUid.value);
        const label = `Deductive: ${poly?.callsign ?? deductiveUid.value}`;
        await writeAreaLog(sub, 'deductive', label, deductiveUid.value);
        try {
            const folder = await ensureMissionFolder(sub, SEARCH_AREA_FOLDER);
            await sub.layer.attachFeatures(folder.uid, [deductiveUid.value]);
        } catch (attachErr) {
            console.warn('Failed to file deductive polygon into Search Area folder', attachErr);
        }
        await loadAreas(sub);
        status.value = `Saved deductive search area to the MGMT DataSync.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

// ---- ROW Segments (persist like Segmentation; optional, not an accordion step)

const searchAreaFeatureUids = computed(() => {
    const uids = new Set<string>();
    for (const a of sentAreas.value) {
        if (a.key === IPP_KEY) continue;
        if (a.uuid) uids.add(a.uuid);
    }
    return uids;
});

const availableRowPolygons = computed(() =>
    missionPolygons.value.filter((p) =>
        !rowSegments.value[p.uid]
        && !searchSegments.value[p.uid]
        && !searchAreaFeatureUids.value.has(p.uid)),
);

const rowSegmentRows = computed<RowSegmentRow[]>(() =>
    Object.entries(rowSegments.value)
        .map(([uid, rec]) => ({
            uid,
            callsign: rec.callsign || uid,
            created: rec.created || '',
        }))
        .sort((a, b) => a.callsign.localeCompare(b.callsign) || a.uid.localeCompare(b.uid)),
);

async function onAddRowSegments(): Promise<void> {
    if (!requireActiveMission()) return;
    await addRowSegments();
}

async function addRowSegments(): Promise<void> {
    if (!activeMission.value || !rowUids.value.length) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const mission = activeMission.value;
        const planning = schemaMission(mission);
        const next: SegmentMap = { ...rowSegments.value };
        const now = new Date().toISOString();
        const registeredUids: string[] = [];
        let moved = 0;
        for (const uid of [...rowUids.value]) {
            const poly = missionPolygons.value.find((p) => p.uid === uid);
            let finalUid = uid;
            if (poly?.onCommonMap && mission.mgmt && poly.geometry) {
                const ring = ringFromGeometry(poly.geometry);
                if (ring) {
                    finalUid = await pushPolygonToMission({
                        missionGuid: planning.guid,
                        missionToken: planning.missionToken,
                        callsign: poly.callsign,
                        ring,
                        center: ringCentroid(ring),
                    });
                    try {
                        await deletePolygonFromMission({
                            missionGuid: mission.guid,
                            uid,
                            missiontoken: missionAuthToken(mission) || undefined,
                        });
                    } catch { /* copy exists in MGMT; stale common copy is cosmetic */ }
                    moved++;
                }
            }
            next[finalUid] = {
                callsign: poly?.callsign ?? finalUid,
                created: next[finalUid]?.created || now,
            };
            registeredUids.push(finalUid);
        }
        rowContentHash.value = await saveRowSegmentsToMission(mission, next, rowContentHash.value);
        rowSegments.value = next;
        rowUids.value = [];
        try {
            const sub = await loadSub();
            const folder = await ensureMissionFolder(sub, ROW_SEGMENTS_FOLDER);
            await sub.layer.attachFeatures(folder.uid, registeredUids);
        } catch (attachErr) {
            console.warn('Failed to file ROW polygons into ROW Segments folder', attachErr);
        }
        await loadFeatures();
        status.value = `Saved ${registeredUids.length} ROW polygon${registeredUids.length === 1 ? '' : 's'}`
            + (moved ? ` (${moved} moved to ${mission.mgmt?.name ?? 'MGMT'})` : '') + '.';
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

async function removeRowSegment(uid: string): Promise<void> {
    if (!activeMission.value || !rowSegments.value[uid]) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const removed = rowSegments.value[uid];
        const next: SegmentMap = { ...rowSegments.value };
        delete next[uid];
        rowContentHash.value = await saveRowSegmentsToMission(activeMission.value, next, rowContentHash.value);
        rowSegments.value = next;
        status.value = `Removed ${removed.callsign || uid}.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}

// ---- Remove ----------------------------------------------------------------

/** Remove a search area: delete its log entry and (for rings/markers we created) the feature. */
async function removeArea(area: SentArea): Promise<void> {
    if (!activeMission.value) return;
    pushing.value = true; status.value = ''; statusError.value = false;
    try {
        const sub = await loadSub();
        const log = sub.log as unknown as LogApi;
        await log.delete(area.logId);
        // Best-effort: drop the feature from the mission map. Subjective and
        // Deductive reference user-drawn polygons, so leave those in place.
        const ownsFeature = area.key === 'theoretical' || area.key.startsWith('lpb:') || area.key === IPP_KEY
            || isWisarAreaKey(area.key);
        if (ownsFeature) {
            try {
                // Polygons live on the MGMT sync; the IPP point, and WiSAR rings
                // sent to the active DataSync, on the common map.
                const onCommon = area.key === IPP_KEY || area.datasync === 'active';
                const target = onCommon
                    ? { guid: activeMission.value.guid, missionToken: missionAuthToken(activeMission.value) }
                    : planningTarget();
                await deletePolygonFromMission({
                    missionGuid: target.guid,
                    uid: area.uuid,
                    missiontoken: target.missionToken || undefined,
                });
            } catch { /* feature may already be gone; leave the log removal authoritative */ }
        }
        await loadAreas(sub);
        status.value = `Removed ${area.label}.`;
    } catch (err) {
        statusError.value = true;
        status.value = err instanceof Error ? err.message : String(err);
    } finally {
        pushing.value = false;
    }
}
</script>

<style scoped>
.speed-preset {
    line-height: 1.2;
    min-width: 5.5rem;
}

.rotate-180 {
    transform: rotate(-90deg);
}

.transition-transform {
    transition: transform 0.2s ease-out;
}
</style>
