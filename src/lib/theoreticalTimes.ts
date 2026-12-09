/**
 * Prefilling the Theoretical search area card from Subject Information (#68).
 * The card's Time Missing and Time Reported Missing start from the subject's
 * own times; the CAD call-created time is the fallback for the reported time.
 * A field the operator already has is never overwritten by a reload. Pure: the
 * caller turns stored times into datetime-local text first.
 */

/** One subject's times, already as datetime-local text ('' when not entered). */
export interface SubjectTimes {
    /** The subject's case number, e.g. "01". */
    id: string;
    /** Shown in the picker: "01 — Jane Doe". */
    label: string;
    wentMissing: string;
    reportedMissing: string;
}

export interface TheoreticalTimes {
    missing: string;
    reported: string;
}

/** The subject whose times the card uses when the operator has not picked one: the first. */
export function defaultSubject(subjects: readonly SubjectTimes[]): SubjectTimes | undefined {
    return subjects[0];
}

/**
 * The card's times after a load. Each field is filled only while empty:
 * Time Missing from the subject; Time Reported Missing from the subject, else
 * from the CAD call-created time.
 */
export function prefillTheoreticalTimes(
    current: TheoreticalTimes,
    subject: SubjectTimes | undefined,
    cadCallCreated: string,
): TheoreticalTimes {
    return {
        missing: current.missing || subject?.wentMissing || '',
        reported: current.reported || subject?.reportedMissing || cadCallCreated || '',
    };
}

/**
 * The times when the operator picks a subject on purpose: that subject's
 * times replace both fields. A time the subject does not have falls back to
 * the CAD time (reported) or is cleared (missing), so the card never keeps a
 * time that belonged to the previous subject.
 */
export function timesForPickedSubject(subject: SubjectTimes, cadCallCreated: string): TheoreticalTimes {
    return {
        missing: subject.wentMissing,
        reported: subject.reportedMissing || cadCallCreated || '',
    };
}
