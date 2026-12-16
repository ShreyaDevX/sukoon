import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatDay } from "@/lib/dates";
import {
  durationText,
  whenText,
  type PrescribedMedicine,
} from "@/lib/prescriptions";

export type PrescriptionPdfInput = {
  psychiatrist: string;
  patient: string;
  issuedAt: string;
  medicines: PrescribedMedicine[];
  advice: string | null;
  followUpDate: string | null;
};

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const FOOTER_SPACE = 56;
const INK = rgb(0.13, 0.16, 0.15);
const MUTED = rgb(0.4, 0.44, 0.43);
const TEAL = rgb(0.24, 0.44, 0.4);
const SHADE = rgb(0.92, 0.95, 0.94);
const RULE = rgb(0.8, 0.85, 0.84);

/** The built-in PDF fonts cover Latin text only; anything else becomes "?". */
function safe(text: string) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

/** Breaks text into lines that fit a width, keeping paragraphs. */
function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  // Split into paragraphs first: the clean-up below would turn a newline into "?".
  for (const paragraph of text.split(/\r?\n/).map(safe)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      // A word longer than the column is cut so it can't spill out.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut--;
        if (line) lines.push(line);
        line = "";
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      const next = line ? `${line} ${rest}` : rest;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        lines.push(line);
        line = rest;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** A clean A4 prescription. Built on the server; nothing is stored. */
export async function buildPrescriptionPdf(input: PrescriptionPdfInput) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle("Sukoon demo prescription");
  pdf.setAuthor("Sukoon (demo)");

  let page!: PDFPage;
  let y = 0;
  const contentWidth = A4.width - MARGIN * 2;

  function footer(p: PDFPage, number: number, total: number) {
    p.drawLine({
      start: { x: MARGIN, y: FOOTER_SPACE - 12 },
      end: { x: A4.width - MARGIN, y: FOOTER_SPACE - 12 },
      thickness: 0.5,
      color: RULE,
    });
    const note = "Demo app, not a valid prescription.";
    p.drawText(note, {
      x: (A4.width - bold.widthOfTextAtSize(note, 10)) / 2,
      y: FOOTER_SPACE - 30,
      size: 10,
      font: bold,
      color: MUTED,
    });
    if (total > 1) {
      const label = `Page ${number} of ${total}`;
      p.drawText(label, {
        x: A4.width - MARGIN - regular.widthOfTextAtSize(label, 9),
        y: FOOTER_SPACE - 30,
        size: 9,
        font: regular,
        color: MUTED,
      });
    }
  }

  function newPage(first: boolean) {
    page = pdf.addPage([A4.width, A4.height]);
    y = A4.height - MARGIN;
    if (!first) return;
    page.drawText("Sukoon", { x: MARGIN, y: y - 22, size: 24, font: bold, color: TEAL });
    page.drawText("Demo prescription", {
      x: MARGIN,
      y: y - 40,
      size: 11,
      font: regular,
      color: MUTED,
    });
    y -= 56;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: A4.width - MARGIN, y },
      thickness: 1.5,
      color: TEAL,
    });
    y -= 24;
  }

  const ensure = (height: number) => {
    if (y - height < FOOTER_SPACE + 8) newPage(false);
  };

  newPage(true);

  // Who, for whom, when.
  const facts: [string, string][] = [
    ["Psychiatrist", input.psychiatrist],
    ["Patient", input.patient],
    ["Date", formatDay(input.issuedAt)],
  ];
  for (const [label, value] of facts) {
    page.drawText(label, { x: MARGIN, y, size: 10, font: regular, color: MUTED });
    const lines = wrap(value, bold, 12, contentWidth - 100);
    for (const line of lines) {
      page.drawText(line, { x: MARGIN + 100, y, size: 12, font: bold, color: INK });
      y -= 16;
    }
    y -= 2;
  }
  y -= 12;

  // Medicines table.
  page.drawText("Medicines", { x: MARGIN, y, size: 14, font: bold, color: TEAL });
  y -= 10;
  const cols = [
    { title: "Medicine", width: 108 },
    { title: "Dose", width: 64 },
    { title: "Timing", width: 100 },
    { title: "Instructions", width: 108 },
    { title: "Duration", width: contentWidth - 108 - 64 - 100 - 108 },
  ];
  const pad = 6;
  const size = 10;
  const lead = 13;

  function headerRow() {
    ensure(26);
    page.drawRectangle({ x: MARGIN, y: y - 22, width: contentWidth, height: 22, color: SHADE });
    let x = MARGIN;
    for (const col of cols) {
      page.drawText(col.title, { x: x + pad, y: y - 15, size: 9, font: bold, color: MUTED });
      x += col.width;
    }
    y -= 22;
  }
  headerRow();

  for (const m of input.medicines) {
    const cells = [
      wrap(m.name, bold, size, cols[0].width - pad * 2),
      wrap(m.dose, regular, size, cols[1].width - pad * 2),
      wrap(whenText(m) || "-", regular, size, cols[2].width - pad * 2),
      wrap(m.instructions || "-", regular, size, cols[3].width - pad * 2),
      wrap(durationText(m.start_date, input.issuedAt) || "-", regular, size, cols[4].width - pad * 2),
    ];
    const height = Math.max(...cells.map((c) => c.length)) * lead + 10;
    if (y - height < FOOTER_SPACE + 8) {
      newPage(false);
      headerRow();
    }
    let x = MARGIN;
    cells.forEach((lines, i) => {
      lines.forEach((line, n) =>
        page.drawText(line, {
          x: x + pad,
          y: y - 15 - n * lead,
          size,
          font: i === 0 ? bold : regular,
          color: INK,
        }),
      );
      x += cols[i].width;
    });
    y -= height;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: A4.width - MARGIN, y },
      thickness: 0.5,
      color: RULE,
    });
  }
  y -= 24;

  // Advice and follow-up.
  if (input.advice) {
    const lines = wrap(input.advice, regular, 11, contentWidth);
    ensure(40);
    page.drawText("Advice", { x: MARGIN, y, size: 14, font: bold, color: TEAL });
    y -= 20;
    for (const line of lines) {
      ensure(lead + 3);
      page.drawText(line, { x: MARGIN, y, size: 11, font: regular, color: INK });
      y -= 15;
    }
    y -= 14;
  }
  if (input.followUpDate) {
    ensure(40);
    page.drawText("Follow-up", { x: MARGIN, y, size: 14, font: bold, color: TEAL });
    y -= 20;
    page.drawText(formatDay(input.followUpDate), { x: MARGIN, y, size: 11, font: regular, color: INK });
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => footer(p, i + 1, pages.length));
  return pdf.save();
}
