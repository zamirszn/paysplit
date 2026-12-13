import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const BOTTOM_MARGIN = 48;

/**
 * pdf-lib's standard fonts use WinAnsi. Replace characters outside the safe
 * range so a beneficiary name with an unusual glyph cannot break a receipt.
 * Money is formatted with `formatMinorAscii`, never the `₦` symbol.
 */
export function sanitizePdfText(value: string): string {
  return value
    .replaceAll("\r", "")
    .replaceAll("\t", "    ")
    .split("\n")
    .join(" ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

export interface PdfTextOptions {
  size?: number;
  bold?: boolean;
  color?: { r: number; g: number; b: number };
  gapAfter?: number;
}

export class PdfWriter {
  private constructor(
    private readonly doc: PDFDocument,
    private readonly regular: PDFFont,
    private readonly boldFont: PDFFont,
    private page: PDFPage,
    private y: number,
  ) {}

  static async create(): Promise<PdfWriter> {
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    return new PdfWriter(doc, regular, boldFont, page, PAGE_HEIGHT - MARGIN);
  }

  get contentWidth(): number {
    return PAGE_WIDTH - MARGIN * 2;
  }

  get left(): number {
    return MARGIN;
  }

  private ensure(space: number): void {
    if (this.y - space < BOTTOM_MARGIN) {
      this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  text(value: string, options: PdfTextOptions = {}): void {
    const size = options.size ?? 10;
    const text = sanitizePdfText(value);
    this.ensure(size + (options.gapAfter ?? 4));
    const color = options.color ?? { r: 0.07, g: 0.07, b: 0.07 };
    this.page.drawText(text, {
      x: MARGIN,
      y: this.y - size,
      size,
      font: options.bold ? this.boldFont : this.regular,
      color: rgb(color.r, color.g, color.b),
    });
    this.y -= size + (options.gapAfter ?? 4);
  }

  textAt(value: string, x: number, width: number, options: PdfTextOptions = {}): void {
    const size = options.size ?? 9;
    const font = options.bold ? this.boldFont : this.regular;
    const text = fitText(font, sanitizePdfText(value), size, width);
    this.page.drawText(text, {
      x,
      y: this.y - size,
      size,
      font,
      color: rgb(0.07, 0.07, 0.07),
    });
  }

  row(cells: Array<{ value: string; x: number; width: number; bold?: boolean }>, size = 9): void {
    this.ensure(size + 6);
    for (const cell of cells) {
      this.textAt(cell.value, cell.x, cell.width, { size, bold: cell.bold });
    }
    this.y -= size + 6;
  }

  gap(height: number): void {
    this.ensure(height);
    this.y -= height;
  }

  rule(): void {
    this.ensure(12);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y - 4 },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y - 4 },
      thickness: 0.5,
      color: rgb(0.78, 0.78, 0.78),
    });
    this.y -= 12;
  }

  async save(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

/**
 * Truncates text with an ellipsis to fit a column. Uses the embedded font's
 * own metrics instead of guessing character widths.
 */
export function fitText(font: PDFFont, value: string, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(value, size) <= maxWidth) return value;
  const ellipsis = "...";
  let text = value;
  while (text.length > 0 && font.widthOfTextAtSize(`${text}${ellipsis}`, size) > maxWidth) {
    text = text.slice(0, -1);
  }
  return `${text}${ellipsis}`;
}
