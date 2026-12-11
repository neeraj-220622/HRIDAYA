import PDFDocument from 'pdfkit';
import { IChecklistResponseItem, IInspectionReport } from '../models/inspection.model';

const COLORS = {
  terracotta: '#B85F38',
  deepBrown: '#3A2016',
  beige: '#F6E8DF',
  cream: '#FCF4EE',
  border: '#EBD4C6',
  ink: '#2B1A12',
  muted: '#8A6A5C',
  danger: '#A8382A',
  white: '#FFFFFF',
};

function drawWatermarkOnPage(doc: PDFKit.PDFDocument): void {
  const cx = doc.page.width / 2;
  const cy = doc.page.height / 2;
  doc.save();
  doc.opacity(0.06);
  doc.translate(cx, cy);
  doc.rotate(-35);
  doc
    .font('Helvetica-Bold')
    .fontSize(68)
    .fillColor(COLORS.terracotta)
    .text('HRIDAYA', -190, -34, { width: 380, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(14)
    .fillColor(COLORS.deepBrown)
    .text('A LITTLE FROM YOU', -160, 36, {
      width: 320,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
}

function getAnswerDisplay(item: IChecklistResponseItem): {
  label: 'YES' | 'NO' | 'NOT APPLICABLE' | 'UNANSWERED';
  color: string;
} {
  if (item.observedValue === 'Yes' || item.result === 'VERIFIED') {
    return { label: 'YES', color: COLORS.deepBrown };
  }
  if (item.observedValue === 'No' || item.result === 'NOT_VERIFIED') {
    return { label: 'NO', color: COLORS.danger };
  }
  if (item.observedValue === 'Not Applicable' || item.result === 'NOT_APPLICABLE') {
    return { label: 'NOT APPLICABLE', color: COLORS.muted };
  }
  return { label: 'UNANSWERED', color: COLORS.muted };
}

export async function generateInspectionReportPdf(
  report: IInspectionReport
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 44,
      size: 'A4',
      bufferPages: true,
    });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 88; // 44px margins
    const inst = report.institutionSnapshot;
    const isOrphanage = inst.institutionType === 'ORPHANAGE';
    const categoryLabel = isOrphanage ? 'ORPHANAGE' : 'OLD AGE HOME';

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > doc.page.height - 62) {
        doc.addPage();
        doc.y = 48;
      }
    };

    // 1. Formal Organization Header
    doc.rect(0, 0, pageWidth, 98).fill(COLORS.deepBrown);
    doc.rect(0, 98, pageWidth, 4).fill(COLORS.terracotta);

    doc
      .fillColor('#E9B68F')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('HRIDAYA — A LITTLE FROM YOU', 44, 18);

    doc
      .fillColor(COLORS.cream)
      .font('Helvetica-Bold')
      .fontSize(17)
      .text('PHYSICAL INSTITUTION INSPECTION REPORT', 44, 34);

    doc
      .fillColor('#E9B68F')
      .font('Helvetica')
      .fontSize(9)
      .text(
        `Category: ${categoryLabel}   |   Report ID: ${report.reportCode}   |   Visit #${report.visitNumber}`,
        44,
        58
      );

    doc
      .fillColor(COLORS.cream)
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Submitted: ${new Date(report.submittedAt).toLocaleString('en-IN')}`,
        44,
        74,
        { lineBreak: false }
      );

    doc.y = 118;

    // 2. Institution & Inspection Information Table
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text('1. INSTITUTION & INSPECTION INFORMATION', 44, doc.y);
    doc.moveDown(0.4);

    const infoRows: Array<[string, string, string, string]> = [
      [
        'Institution Name',
        inst.name,
        'Institution Type',
        categoryLabel,
      ],
      [
        'Registration No.',
        inst.registrationNumber || 'Not specified',
        'Declared Capacity',
        inst.residentCapacity !== undefined
          ? `${inst.residentCapacity} residents`
          : 'Not specified',
      ],
      [
        'Representative',
        `${inst.representativeName || 'On file'}${
          inst.representativeDesignation ? ` (${inst.representativeDesignation})` : ''
        }`,
        'Contact Details',
        `${inst.contactPhone} • ${inst.contactEmail}`,
      ],
      [
        'Field Officer',
        `${report.officerSnapshot.name} (${report.officerId.toString()})`,
        'Visit Date & No.',
        `${new Date(report.startedAt).toLocaleDateString('en-IN')} • Visit #${report.visitNumber}`,
      ],
    ];

    const halfW = contentWidth / 2;
    const labelW = 92;
    const valueW = halfW - labelW;

    for (const [l1, v1, l2, v2] of infoRows) {
      ensureSpace(26);
      const y = doc.y;
      const rowH = 24;

      doc.rect(44, y, labelW, rowH).fillAndStroke(COLORS.beige, COLORS.border);
      doc.rect(44 + labelW, y, valueW, rowH).fillAndStroke(COLORS.white, COLORS.border);
      doc.rect(44 + halfW, y, labelW, rowH).fillAndStroke(COLORS.beige, COLORS.border);
      doc
        .rect(44 + halfW + labelW, y, valueW, rowH)
        .fillAndStroke(COLORS.white, COLORS.border);

      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(COLORS.deepBrown)
        .text(l1, 49, y + 7, { width: labelW - 8, lineBreak: false });
      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor(COLORS.ink)
        .text(v1, 49 + labelW, y + 7, { width: valueW - 10, ellipsis: true, lineBreak: false });

      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(COLORS.deepBrown)
        .text(l2, 49 + halfW, y + 7, { width: labelW - 8, lineBreak: false });
      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor(COLORS.ink)
        .text(v2, 49 + halfW + labelW, y + 7, {
          width: valueW - 10,
          ellipsis: true,
          lineBreak: false,
        });

      doc.y = y + rowH;
    }

    // Full-width Address row
    ensureSpace(32);
    const addrY = doc.y;
    const addrH = Math.max(26, doc.heightOfString(inst.addressText, { width: contentWidth - labelW - 12 }) + 12);
    doc.rect(44, addrY, labelW, addrH).fillAndStroke(COLORS.beige, COLORS.border);
    doc
      .rect(44 + labelW, addrY, contentWidth - labelW, addrH)
      .fillAndStroke(COLORS.white, COLORS.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COLORS.deepBrown)
      .text('Registered Address', 49, addrY + 7, { width: labelW - 8 });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.ink)
      .text(inst.addressText, 49 + labelW, addrY + 7, {
        width: contentWidth - labelW - 12,
      });
    doc.y = addrY + addrH + 14;

    // 3. Inspection Summary Panel
    const allItems = [...report.commonFindings, ...report.categoryFindings];
    let yesCount = 0;
    let noCount = 0;
    let naCount = 0;
    let unansweredCount = 0;
    for (const item of allItems) {
      const disp = getAnswerDisplay(item);
      if (disp.label === 'YES') yesCount++;
      else if (disp.label === 'NO') noCount++;
      else if (disp.label === 'NOT APPLICABLE') naCount++;
      else unansweredCount++;
    }

    ensureSpace(58);
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text('2. INSPECTION SUMMARY (FACTUAL COUNTS)', 44, doc.y);
    doc.moveDown(0.35);

    const sumY = doc.y;
    const boxW = contentWidth / 5;
    const summaryCells = [
      { label: 'Total Questions', value: String(allItems.length) },
      { label: 'Yes Responses', value: String(yesCount) },
      { label: 'No Responses', value: String(noCount) },
      { label: 'Not Applicable', value: String(naCount) },
      { label: 'Unanswered', value: String(unansweredCount) },
    ];
    summaryCells.forEach((cell, idx) => {
      const x = 44 + idx * boxW;
      doc.rect(x, sumY, boxW, 38).fillAndStroke(COLORS.cream, COLORS.border);
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor(COLORS.deepBrown)
        .text(cell.value, x, sumY + 6, { width: boxW, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(cell.label, x, sumY + 23, { width: boxW, align: 'center' });
    });
    doc.y = sumY + 50;

    // 4. Sectioned Checklist Findings Table
    const sectionOrder = isOrphanage
      ? [
          { title: 'Step 1 — Institution Identity & Registration', keys: ['IDENTITY_REGISTRATION'] },
          { title: 'Step 2 — Residents & Capacity', keys: ['CHILDREN_ACCOMMODATION'] },
          { title: 'Step 3 — Facilities & Living Conditions', keys: ['FOOD_HYGIENE'] },
          {
            title: 'Step 4 — Safety, Staff & Records',
            keys: ['CHILD_CARE_SAFETY', 'MANAGEMENT_RECORDS'],
          },
        ]
      : [
          { title: 'Step 1 — Institution Identity & Registration', keys: ['IDENTITY_REGISTRATION'] },
          { title: 'Step 2 — Residents & Capacity', keys: ['RESIDENTS_ACCOMMODATION'] },
          { title: 'Step 3 — Facilities & Living Conditions', keys: ['ACCESSIBILITY_HYGIENE'] },
          {
            title: 'Step 4 — Safety, Staff & Records',
            keys: ['HEALTH_SAFETY', 'MANAGEMENT_RECORDS'],
          },
        ];

    ensureSpace(40);
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text(`3. ${categoryLabel} CHECKLIST FINDINGS`, 44, doc.y);
    doc.moveDown(0.3);

    const colNum = 26;
    const colAns = 86;
    const colObs = 128;
    const colQ = contentWidth - colNum - colAns - colObs;

    let globalIndex = 0;
    for (const sec of sectionOrder) {
      const secItems = allItems.filter((item) => sec.keys.includes(item.sectionKey));
      if (secItems.length === 0) continue;

      ensureSpace(64);
      const secY = doc.y;
      doc.rect(44, secY, contentWidth, 20).fill(COLORS.deepBrown);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(COLORS.cream)
        .text(sec.title.toUpperCase(), 50, secY + 6, { width: contentWidth - 12 });
      doc.y = secY + 20;

      // Table column header
      const hdrY = doc.y;
      doc.rect(44, hdrY, contentWidth, 18).fillAndStroke(COLORS.beige, COLORS.border);
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.deepBrown);
      doc.text('#', 48, hdrY + 5, { width: colNum - 6 });
      doc.text('Inspection Criterion', 44 + colNum + 4, hdrY + 5, { width: colQ - 8 });
      doc.text('Answer', 44 + colNum + colQ + 4, hdrY + 5, { width: colAns - 8 });
      doc.text('Observed / Remarks', 44 + colNum + colQ + colAns + 4, hdrY + 5, {
        width: colObs - 8,
      });
      doc.y = hdrY + 18;

      for (const item of secItems) {
        globalIndex++;
        const disp = getAnswerDisplay(item);
        const obsParts: string[] = [];
        if (
          item.observedValue &&
          item.observedValue !== 'Yes' &&
          item.observedValue !== 'No' &&
          item.observedValue !== 'Not Applicable'
        ) {
          obsParts.push(`Count: ${item.observedValue}`);
        }
        if (item.registeredValue) obsParts.push(`Reg: ${item.registeredValue}`);
        if (item.remarks) obsParts.push(item.remarks);
        const obsText = obsParts.join(' | ') || '—';

        doc.font('Helvetica').fontSize(8.2);
        const qH = doc.heightOfString(item.label, { width: colQ - 10 });
        doc.font('Helvetica').fontSize(7.8);
        const oH = doc.heightOfString(obsText, { width: colObs - 10 });
        const rowH = Math.max(22, Math.max(qH, oH) + 10);

        ensureSpace(rowH + 4);
        const rY = doc.y;
        doc.rect(44, rY, colNum, rowH).fillAndStroke(COLORS.white, COLORS.border);
        doc.rect(44 + colNum, rY, colQ, rowH).fillAndStroke(COLORS.white, COLORS.border);
        doc
          .rect(44 + colNum + colQ, rY, colAns, rowH)
          .fillAndStroke(COLORS.white, COLORS.border);
        doc
          .rect(44 + colNum + colQ + colAns, rY, colObs, rowH)
          .fillAndStroke(COLORS.white, COLORS.border);

        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(COLORS.muted)
          .text(String(globalIndex), 46, rY + 6, { width: colNum - 4, align: 'center' });

        doc
          .font('Helvetica')
          .fontSize(8.2)
          .fillColor(COLORS.ink)
          .text(item.label, 44 + colNum + 5, rY + 6, { width: colQ - 10 });

        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(disp.color)
          .text(disp.label, 44 + colNum + colQ + 4, rY + 6, {
            width: colAns - 8,
            align: 'center',
          });

        doc
          .font('Helvetica')
          .fontSize(7.8)
          .fillColor(COLORS.muted)
          .text(obsText, 44 + colNum + colQ + colAns + 5, rY + 6, {
            width: colObs - 10,
          });

        doc.y = rY + rowH;
      }
      doc.moveDown(0.6);
    }

    // 5. Additional Observations (Full wrapped text)
    const obsBody = report.overallSummary?.trim() || 'No additional observations recorded.';
    const obsBoxH = Math.max(
      44,
      doc.heightOfString(obsBody, { width: contentWidth - 20 }) + 20
    );
    ensureSpace(obsBoxH + 30);
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text('4. ADDITIONAL OBSERVATIONS', 44, doc.y);
    doc.moveDown(0.3);
    const boxY = doc.y;
    doc.rect(44, boxY, contentWidth, obsBoxH).fillAndStroke(COLORS.cream, COLORS.border);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLORS.ink)
      .text(obsBody, 54, boxY + 10, { width: contentWidth - 20 });
    doc.y = boxY + obsBoxH + 14;

    // 6. Evidence & Submitted Document Summary
    ensureSpace(64);
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text('5. EVIDENCE & DOCUMENT REFERENCES', 44, doc.y);
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.ink);
    doc.text(
      `Submitted Institution Documents (${inst.submittedDocuments.length}): ${
        inst.submittedDocuments.map((d) => `[${d.category}] ${d.originalFileName}`).join('; ') ||
        'None listed'
      }`,
      44,
      doc.y,
      { width: contentWidth }
    );
    doc.moveDown(0.25);
    doc.text(
      `Field Inspection Evidence (${report.evidenceReferences.length}): ${
        report.evidenceReferences
          .map((e) => `[${e.category}] ${e.description} (${e.originalName})`)
          .join('; ') || 'None uploaded'
      }`,
      44,
      doc.y,
      { width: contentWidth }
    );
    doc.moveDown(0.9);

    // 7. Formal Field Officer Signature Section
    ensureSpace(106);
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(COLORS.terracotta)
      .text('6. FIELD OFFICER DECLARATION & SIGNATURE', 44, doc.y);
    doc.moveDown(0.35);

    const sigY = doc.y;
    doc.rect(44, sigY, contentWidth, 86).fillAndStroke(COLORS.cream, COLORS.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(COLORS.deepBrown)
      .text('Field Officer Signature:  _______________________________', 56, sigY + 14);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.ink)
      .text(`Name: ${report.officerSnapshot.name}`, 56, sigY + 34)
      .text('Designation: Field Officer', 56, sigY + 48)
      .text(
        `Submission Date: ${new Date(report.submittedAt).toLocaleString('en-IN')}`,
        310,
        sigY + 34
      )
      .text(`Report ID: ${report.reportCode}`, 310, sigY + 48);
    doc
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(
        'Advisory verification record for HRIDAYA Admin review. Final approval or rejection rests solely with HRIDAYA Admin.',
        56,
        sigY + 66,
        { width: contentWidth - 24 }
      );

    // 8. Watermark & Footer with Page X of Y on every page
    // Zero bottom margin while drawing headers/footers on buffered pages so
    // PDFKit does not emit extra blank pages when footerY sits near the bottom edge.
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      drawWatermarkOnPage(doc);

      const footerY = doc.page.height - 34;
      doc
        .moveTo(44, footerY - 6)
        .lineTo(pageWidth - 44, footerY - 6)
        .strokeColor(COLORS.border)
        .lineWidth(0.75)
        .stroke();

      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(
          `HRIDAYA — A Little From You  |  Report ID: ${report.reportCode}  |  Confidential Verification Record`,
          44,
          footerY,
          { width: contentWidth - 80, lineBreak: false }
        );

      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor(COLORS.deepBrown)
        .text(`Page ${i + 1} of ${range.count}`, pageWidth - 120, footerY, {
          width: 76,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  });
}
