import { PDFDocument, StandardFonts, rgb } from '../vendor/pdf-lib.esm.min.js';
import type { PDFFont, PDFPage } from '../vendor/pdf-lib.esm.min.js';
import templateUrl from '../assets/ics-234-template.pdf?url';
import {
    MAX_OBJECTIVES,
    ics234MatrixRows,
    type Ics234MatrixRow,
    type ObjectiveRow,
} from './incidentPost.ts';
import { formatDatetimeForPdf } from './ics234Datetime.ts';
import { toPdfWinAnsiText } from './pdfWinAnsiText.ts';
import { localDateString } from './localTime.ts';
import { loadTemplateBytes as readTemplate } from './templateLoader.ts';
import { EditableFields } from './pdfFormFields.ts';

export interface Ics234Header {
    incidentName: string;
    incidentLocation: string;
    operationalPeriodFrom: string;
    operationalPeriodTo: string;
    preparedByName: string;
    preparedByTitle: string;
    preparedBySignature: string;
    preparedByDateTime: string;
}

export const ICS234_MISSION_FILENAME = 'ICS-234.pdf';
/** PDF form field name for the header's Incident Name box. */
export const ICS234_INCIDENT_NAME_FIELD = 'Incident Name';

const TEMPLATE_FORM_PAGE_INDEX = 1;
const PAGE_W = 612;
const PAGE_H = 792;
const FONT_SIZE = 9;
const LINE_HEIGHT = 11;
const CELL_PAD = 3;
const GRID_LINE = rgb(0, 0, 0);
const GRID_THICKNESS = 0.75;

interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** Layout tuned for 9pt Helvetica on the ICS 234-CG form page (page 2 of template). */
const LAYOUT = {
    header: {
        incidentName: { x: 37.32, y: 680.28, w: 177.6, h: 25.68 },
        incidentLocation: { x: 216.96, y: 680.28, w: 177.72, h: 25.68 },
        periodFrom: { x: 424.27, y: 681.4, w: 72, h: 20.16 },
        periodTo: { x: 500.72, y: 681.78, w: 72.36, h: 20.16 },
    },
    matrix: {
        /** Template AcroForm row bottoms (row 1 = top). */
        rows: [
            { y: 573.48, h: 66.96 },
            { y: 504.36, h: 67.2 },
            { y: 435.6, h: 66.96 },
            { y: 366.6, h: 67.2 },
            { y: 297.6, h: 67.2 },
            { y: 228.84, h: 66.96 },
            { y: 159.84, h: 67.2 },
            { y: 91.08, h: 66.96 },
        ] as const,
        columns: [
            { x: 37.68, w: 176.88 },
            { x: 217.32, w: 177 },
            { x: 397.08, w: 176.88 },
        ] as const,
        /** Horizontal rule under boxes 1–3 / above column headers 4–6. */
        headerRuleY: 680.28,
        /** Horizontal rule under column headers / above row 1 data. */
        columnHeaderRuleY: 573.48 + 66.96,
        /** Horizontal rule above footer box 7. */
        footerRuleY: 91.08,
    },
    footer: {
        name: { x: 37.2, y: 36, w: 145.32, h: 20.16 },
        title: { x: 184.32, y: 36, w: 144.96, h: 20.16 },
        signature: { x: 331.08, y: 36, w: 145.32, h: 20.16 },
        dateTime: { x: 478.2, y: 36, w: 96.24, h: 20.16 },
    },
    pageNumber: { x: 468, y: 12, w: 120, h: 14 },
} as const;

/** Regions to white-out (template AcroForm boxes and page placeholder). */
const WHITE_OUT_RECTS: Rect[] = [
    ...Object.values(LAYOUT.header),
    ...Object.values(LAYOUT.footer),
    LAYOUT.pageNumber,
    // Original matrix form fields (rows 1–8 × 3 columns)
    ...LAYOUT.matrix.rows.flatMap((row) => (
        LAYOUT.matrix.columns.map((col) => ({ x: col.x, y: row.y, w: col.w, h: row.h }))
    )),
];

let templateBytesPromise: Promise<ArrayBuffer> | null = null;

function loadTemplateBytes(): Promise<ArrayBuffer> {
    if (!templateBytesPromise) {
        templateBytesPromise = readTemplate(templateUrl, 'ICS 234');
    }
    return templateBytesPromise;
}

function matrixRowRect(rowIndex: number): { objective: Rect; strategy: Rect; tactic: Rect } {
    const row = LAYOUT.matrix.rows[rowIndex];
    const [obj, strat, tac] = LAYOUT.matrix.columns;
    return {
        objective: { x: obj.x, y: row.y, w: obj.w, h: row.h },
        strategy: { x: strat.x, y: row.y, w: strat.w, h: row.h },
        tactic: { x: tac.x, y: row.y, w: tac.w, h: row.h },
    };
}

function matrixGridBounds(): { left: number; right: number; bottom: number; top: number } {
    const [firstCol, , lastCol] = LAYOUT.matrix.columns;
    const firstRow = LAYOUT.matrix.rows[0];
    const lastRow = LAYOUT.matrix.rows[LAYOUT.matrix.rows.length - 1];
    return {
        left: firstCol.x,
        right: lastCol.x + lastCol.w,
        bottom: lastRow.y,
        top: firstRow.y + firstRow.h,
    };
}

function drawHLine(page: PDFPage, x1: number, x2: number, y: number): void {
    page.drawLine({
        start: { x: x1, y },
        end: { x: x2, y },
        thickness: GRID_THICKNESS,
        color: GRID_LINE,
    });
}

function drawVLine(page: PDFPage, x: number, y1: number, y2: number): void {
    page.drawLine({
        start: { x, y: y1 },
        end: { x, y: y2 },
        thickness: GRID_THICKNESS,
        color: GRID_LINE,
    });
}

/** Redraw grid lines covered by white-out over AcroForm fields. */
function drawGridLines(page: PDFPage): void {
    const { left, right, bottom, top } = matrixGridBounds();
    const [col1, col2] = LAYOUT.matrix.columns;
    const colDivider1 = col1.x + col1.w;
    const colDivider2 = col2.x + col2.w;

    // Between boxes 1–3 and column headers 4–6.
    drawHLine(page, left, right, LAYOUT.matrix.headerRuleY);
    // Under column headers, above objective row 1.
    drawHLine(page, left, right, LAYOUT.matrix.columnHeaderRuleY);

    // Between each objective row (template row bottom edges).
    for (const row of LAYOUT.matrix.rows) {
        drawHLine(page, left, right, row.y);
    }

    // Between boxes 1/4 and 2/5, and 2/5 and 3/6 (full matrix height).
    drawVLine(page, colDivider1, bottom, top);
    drawVLine(page, colDivider2, bottom, top);
    drawVLine(page, left, bottom, top);
    drawVLine(page, right, bottom, top);

    // Vertical separator between boxes 1/2 and 2/5 in the header row.
    const headerTop = LAYOUT.header.incidentName.y + LAYOUT.header.incidentName.h;
    drawVLine(page, colDivider1, LAYOUT.matrix.headerRuleY, headerTop);

    // Above footer box 7 (same as bottom matrix rule; one draw is enough).

    const footerTop = LAYOUT.footer.name.y + LAYOUT.footer.name.h;
    drawHLine(page, LAYOUT.footer.name.x, LAYOUT.footer.dateTime.x + LAYOUT.footer.dateTime.w, LAYOUT.footer.name.y);
    drawVLine(page, LAYOUT.footer.title.x, LAYOUT.footer.name.y, footerTop);
    drawVLine(page, LAYOUT.footer.signature.x, LAYOUT.footer.name.y, footerTop);
    drawVLine(page, LAYOUT.footer.dateTime.x, LAYOUT.footer.name.y, footerTop);
}

function wrapLines(text: string, font: PDFFont, maxWidth: number): string[] {
    const normalized = toPdfWinAnsiText(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalized) return [];

    const lines: string[] = [];
    for (const paragraph of normalized.split('\n')) {
        const words = paragraph.split(/\s+/).filter(Boolean);
        if (!words.length) continue;

        let line = words[0];
        for (let i = 1; i < words.length; i++) {
            const next = `${line} ${words[i]}`;
            if (font.widthOfTextAtSize(next, FONT_SIZE) <= maxWidth) {
                line = next;
            } else {
                lines.push(line);
                line = words[i];
            }
        }
        lines.push(line);
    }
    return lines;
}

function maxLinesForRect(rect: Rect): number {
    return Math.max(1, Math.floor((rect.h - CELL_PAD * 2) / LINE_HEIGHT));
}

function drawWrappedCell(
    page: PDFPage,
    font: PDFFont,
    text: string,
    rect: Rect,
): void {
    const contentW = rect.w - CELL_PAD * 2;
    const lines = wrapLines(text, font, contentW).slice(0, maxLinesForRect(rect));
    let y = rect.y + rect.h - CELL_PAD - FONT_SIZE;
    for (const line of lines) {
        page.drawText(line, {
            x: rect.x + CELL_PAD,
            y,
            size: FONT_SIZE,
            font,
        });
        y -= LINE_HEIGHT;
    }
}

function drawSingleLine(
    page: PDFPage,
    font: PDFFont,
    text: string,
    rect: Rect,
): void {
    const trimmed = toPdfWinAnsiText(text).trim();
    if (!trimmed) return;
    page.drawText(trimmed, {
        x: rect.x + CELL_PAD,
        y: rect.y + (rect.h - FONT_SIZE) / 2,
        size: FONT_SIZE,
        font,
    });
}

function whiteOut(page: PDFPage): void {
    for (const r of WHITE_OUT_RECTS) {
        page.drawRectangle({
            x: r.x - 1,
            y: r.y - 1,
            width: r.w + 2,
            height: r.h + 2,
            color: rgb(1, 1, 1),
            borderWidth: 0,
        });
    }
}

/** Matrix rows on one form page. */
export const ICS234_ROWS_PER_PAGE = LAYOUT.matrix.rows.length;

/** Pages the ICS 234-CG needs for its matrix rows (always at least one). */
export function ics234PageCount(rowCount: number): number {
    return Math.max(1, Math.ceil(rowCount / ICS234_ROWS_PER_PAGE));
}

/**
 * Places a value as flat text or, when editable, as a fillable field. The
 * Incident Name is always a field (#78); with `editable` every box is (#79),
 * empty matrix rows included. Header and footer fields are linked, so one
 * edit changes every page.
 */
class Ics234Writer {
    private readonly page: PDFPage;
    private readonly font: PDFFont;
    private readonly fields: EditableFields;
    private readonly editable: boolean;

    constructor(page: PDFPage, font: PDFFont, fields: EditableFields, editable: boolean) {
        this.page = page;
        this.font = font;
        this.fields = fields;
        this.editable = editable;
    }

    line(name: string, text: string, rect: Rect, alwaysField = false): void {
        if (!this.editable && !alwaysField) {
            drawSingleLine(this.page, this.font, text, rect);
            return;
        }
        // Centred where drawSingleLine puts its text, clear of the box label.
        // The field pads its text by 2pt, so x + 1 lines up with drawn text.
        this.fields.add(name, this.page, {
            x: rect.x + 1,
            y: rect.y + (rect.h - FONT_SIZE) / 2 - 3.3,
            w: rect.w - 2,
            h: 13,
        }, text, { size: FONT_SIZE, link: true });
    }

    cell(name: string, text: string, rect: Rect): void {
        if (!this.editable) {
            drawWrappedCell(this.page, this.font, text, rect);
            return;
        }
        this.fields.add(name, this.page, {
            x: rect.x + 1,
            y: rect.y + 1,
            w: rect.w - 2,
            h: rect.h - 2,
        }, text, { size: FONT_SIZE, multiline: true });
    }
}

function drawFormContent(
    writer: Ics234Writer,
    page: PDFPage,
    font: PDFFont,
    header: Ics234Header,
    pageRows: Ics234MatrixRow[],
    firstRowNumber: number,
    pageNum: number,
    pageCount: number,
    editable: boolean,
): void {
    writer.line(ICS234_INCIDENT_NAME_FIELD, header.incidentName, LAYOUT.header.incidentName, true);
    writer.line('Incident Location', header.incidentLocation, LAYOUT.header.incidentLocation);
    writer.line('Operational Period From', formatDatetimeForPdf(header.operationalPeriodFrom), LAYOUT.header.periodFrom);
    writer.line('Operational Period To', formatDatetimeForPdf(header.operationalPeriodTo), LAYOUT.header.periodTo);

    const slots = editable ? ICS234_ROWS_PER_PAGE : pageRows.length;
    for (let i = 0; i < slots; i++) {
        const row = pageRows[i] ?? { objective: '', strategy: '', tactics: '' };
        const rects = matrixRowRect(i);
        const n = firstRowNumber + i;
        writer.cell(`Objective ${n}`, row.objective, rects.objective);
        writer.cell(`Strategy ${n}`, row.strategy, rects.strategy);
        writer.cell(`Tactics ${n}`, row.tactics, rects.tactic);
    }

    writer.line('Prepared By Name', header.preparedByName, LAYOUT.footer.name);
    writer.line('Prepared By Position/Title', header.preparedByTitle, LAYOUT.footer.title);
    writer.line('Prepared By Signature', header.preparedBySignature, LAYOUT.footer.signature);
    writer.line('Prepared By Date/Time', formatDatetimeForPdf(header.preparedByDateTime), LAYOUT.footer.dateTime);

    page.drawText(`Page ${pageNum} of ${pageCount}`, {
        x: LAYOUT.pageNumber.x,
        y: LAYOUT.pageNumber.y,
        size: FONT_SIZE,
        font,
    });
}

/**
 * Fill the ICS 234-CG form page (template page 2), one matrix row per
 * strategy, continuing onto more pages past eight rows (#80).
 */
export async function buildIcs234Pdf(
    rows: ObjectiveRow[],
    header: Ics234Header,
    visibleCount = MAX_OBJECTIVES,
    opts: { editable?: boolean } = {},
): Promise<Uint8Array> {
    const templateBytes = await loadTemplateBytes();
    const templateDoc = await PDFDocument.load(templateBytes);
    const outDoc = await PDFDocument.create();
    const font = await outDoc.embedFont(StandardFonts.Helvetica);
    const fields = new EditableFields(outDoc, font);
    const editable = opts.editable ?? false;

    const matrixRows = ics234MatrixRows(rows, visibleCount);
    const pageCount = ics234PageCount(matrixRows.length);
    for (let p = 0; p < pageCount; p++) {
        const start = p * ICS234_ROWS_PER_PAGE;
        const [templatePage] = await outDoc.copyPages(templateDoc, [TEMPLATE_FORM_PAGE_INDEX]);
        const embedded = await outDoc.embedPage(templatePage);
        const page = outDoc.addPage([PAGE_W, PAGE_H]);
        page.drawPage(embedded, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
        whiteOut(page);
        drawGridLines(page);
        drawFormContent(
            new Ics234Writer(page, font, fields, editable),
            page,
            font,
            header,
            matrixRows.slice(start, start + ICS234_ROWS_PER_PAGE),
            start + 1,
            p + 1,
            pageCount,
            editable,
        );
    }
    fields.finish();

    return outDoc.save();
}

export function defaultIcs234Filename(incidentName: string): string {
    const stamp = localDateString();
    const base = incidentName.trim().replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(0, 80) || 'incident';
    return `ICS-234-CG_${base}_${stamp}.pdf`;
}
