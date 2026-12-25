import PDFDocument from 'pdfkit';

const COLORS = {
  terracotta: '#B85F38',
  deepBrown: '#3A2016',
  beige: '#F6E8DF',
  cream: '#FCF4EE',
  border: '#EBD4C6',
  ink: '#2B1A12',
  muted: '#8A6A5C',
  emerald: '#166534',
  white: '#FFFFFF',
};

export interface DonationReceiptPdfInput {
  receiptNumber: string;
  contributionId: string;
  donorName: string;
  donorTypeLabel: string;
  communityName?: string | null;
  institutionName: string;
  institutionAddress?: string | null;
  institutionRepName?: string | null;
  itemName: string;
  needTitle?: string | null;
  quantity: number;
  unit: string;
  contributionDate: string;
  confirmedSchedule?: string | null;
  completedAt: string;
  deliveryMethodLabel: string;
  finalStatusLabel: string;
  donorDeclarationText?: string | null;
  donorConfirmedAt?: string | null;
  institutionAcknowledgementText?: string | null;
  institutionConfirmedAt?: string | null;
  otpVerifiedAt?: string | null;
}

function drawReceiptWatermark(doc: PDFKit.PDFDocument): void {
  const cx = doc.page.width / 2;
  const cy = doc.page.height / 2;
  doc.save();
  doc.opacity(0.055);
  doc.translate(cx, cy);
  doc.rotate(-32);
  doc
    .font('Helvetica-Bold')
    .fontSize(64)
    .fillColor(COLORS.terracotta)
    .text('HRIDAYA', -180, -32, { width: 360, align: 'center', lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(13)
    .fillColor(COLORS.deepBrown)
    .text('DIGITAL DONATION ACKNOWLEDGEMENT', -180, 34, {
      width: 360,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
}

export async function generateDonationReceiptPdf(
  data: DonationReceiptPdfInput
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

    const contentWidth = doc.page.width - 88;
    drawReceiptWatermark(doc);

    // Header Banner
    doc
      .roundedRect(44, 44, contentWidth, 84, 10)
      .fillAndStroke(COLORS.deepBrown, COLORS.deepBrown);

    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor(COLORS.cream)
      .text('HRIDAYA — A Little From You', 62, 58, { width: contentWidth - 36 });

    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#E9B68F')
      .text('Digital Donation Acknowledgement & Mutual Handover Receipt', 62, 84, {
        width: contentWidth - 36,
      });

    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(COLORS.cream)
      .text(`Receipt No: ${data.receiptNumber}`, 62, 105, {
        width: contentWidth - 36,
      });

    doc.y = 144;

    // Metadata strip
    doc
      .roundedRect(44, doc.y, contentWidth, 38, 8)
      .fillAndStroke(COLORS.beige, COLORS.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.muted)
      .text('CONTRIBUTION ID', 58, doc.y + 8)
      .text('FINAL STATUS', 310, doc.y + 8);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(COLORS.ink)
      .text(data.contributionId, 58, doc.y + 20, { width: 240 })
      .fillColor(COLORS.emerald)
      .text(data.finalStatusLabel, 310, doc.y + 20, { width: 200 });

    doc.y += 52;

    const drawSectionHeader = (title: string) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(COLORS.terracotta)
        .text(title.toUpperCase(), 44, doc.y);
      doc
        .moveTo(44, doc.y + 3)
        .lineTo(44 + contentWidth, doc.y + 3)
        .lineWidth(0.8)
        .strokeColor(COLORS.border)
        .stroke();
      doc.y += 10;
    };

    const drawRow = (label: string, value: string) => {
      const startY = doc.y;
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(COLORS.muted)
        .text(label, 48, startY, { width: 155 });
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(COLORS.ink)
        .text(value || '—', 210, startY, { width: contentWidth - 170 });
      doc.y = Math.max(doc.y, startY + 16) + 3;
    };

    // Parties
    drawSectionHeader('Donor & Institution Details');
    drawRow('Donor Name', data.donorName);
    drawRow(
      'Contributor Type',
      data.communityName
        ? `${data.donorTypeLabel} (${data.communityName})`
        : data.donorTypeLabel
    );
    drawRow('Receiving Institution', data.institutionName);
    if (data.institutionRepName) {
      drawRow('Institution Representative', data.institutionRepName);
    }
    if (data.institutionAddress) {
      drawRow('Institution Address', data.institutionAddress);
    }

    doc.y += 8;

    // Contribution Details
    drawSectionHeader('Contribution & Handover Details');
    drawRow('Donated Item(s)', data.itemName);
    if (data.needTitle && data.needTitle !== data.itemName) {
      drawRow('Linked Requirement', data.needTitle);
    }
    drawRow('Quantity & Unit', `${data.quantity} ${data.unit}`);
    drawRow('Contribution Date', data.contributionDate);
    drawRow('Confirmed Schedule', data.confirmedSchedule || 'Not scheduled');
    drawRow('Handover / Completed At', data.completedAt);
    drawRow('Delivery Method', data.deliveryMethodLabel);
    drawRow('Final Status', data.finalStatusLabel);

    doc.y += 8;

    // Mutual Acknowledgements & OTP Verification
    drawSectionHeader('Acknowledgements & Verification');
    drawRow(
      'OTP Verification',
      data.otpVerifiedAt
        ? `Verified via single-use email OTP on ${data.otpVerifiedAt}`
        : 'Verified via single-use email OTP'
    );
    if (data.donorDeclarationText) {
      drawRow(
        'Donor Confirmation',
        `${data.donorDeclarationText}${data.donorConfirmedAt ? ` (Confirmed: ${data.donorConfirmedAt})` : ''}`
      );
    }
    if (data.institutionAcknowledgementText) {
      drawRow(
        'Institution Acknowledgement',
        `${data.institutionAcknowledgementText}${data.institutionConfirmedAt ? ` (Confirmed: ${data.institutionConfirmedAt})` : ''}`
      );
    }

    // Footer
    const footerY = doc.page.height - 56;
    doc
      .moveTo(44, footerY - 8)
      .lineTo(44 + contentWidth, footerY - 8)
      .lineWidth(0.5)
      .strokeColor(COLORS.border)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(
        'This is an official system-generated digital acknowledgement from HRIDAYA — A Little From You. OTP values are never printed on receipts.',
        44,
        footerY,
        { width: contentWidth, align: 'center' }
      );

    doc.end();
  });
}
