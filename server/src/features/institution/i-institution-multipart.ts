import type { Request } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { INSTITUTION_DOCUMENT_MAX_BYTES } from './i-institution-storage';

// Allow 5 MB file payload plus multipart field headers and boundary framing overhead.
const MAX_MULTIPART_BODY_BYTES = INSTITUTION_DOCUMENT_MAX_BYTES + 128 * 1024;

export interface ParsedMultipartUpload {
  fields: Record<string, string>;
  file?: {
    fieldName: string;
    originalFileName: string;
    mimeType: string;
    buffer: Buffer;
  };
}

function extractBoundary(contentTypeHeader: string | undefined): string {
  if (!contentTypeHeader) {
    throw new AppError(
      'Request must use multipart/form-data content type',
      400,
      'INVALID_CONTENT_TYPE'
    );
  }

  const lower = contentTypeHeader.toLowerCase();
  if (!lower.includes('multipart/form-data')) {
    throw new AppError(
      'Request must use multipart/form-data content type',
      400,
      'INVALID_CONTENT_TYPE'
    );
  }

  const match = contentTypeHeader.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = (match?.[1] ?? match?.[2] ?? '').trim();

  if (!boundary) {
    throw new AppError('Missing multipart boundary header', 400, 'INVALID_MULTIPART_BOUNDARY');
  }

  return boundary;
}

function parsePartHeaders(headerBlock: string): {
  fieldName: string;
  fileName?: string;
  contentType: string;
} {
  let dispositionLine = '';
  let contentType = 'application/octet-stream';

  for (const line of headerBlock.split('\r\n')) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) {
      continue;
    }
    const headerName = line.slice(0, colonIndex).trim().toLowerCase();
    const headerValue = line.slice(colonIndex + 1).trim();

    if (headerName === 'content-disposition') {
      dispositionLine = headerValue;
    } else if (headerName === 'content-type') {
      contentType = headerValue.split(';')[0].trim().toLowerCase();
    }
  }

  const nameMatch = dispositionLine.match(/\bname="([^"]*)"/i);
  const fileNameMatch = dispositionLine.match(/\bfilename="([^"]*)"/i);

  return {
    fieldName: nameMatch?.[1] ?? '',
    fileName: fileNameMatch?.[1],
    contentType,
  };
}

async function readRequestStreamWithLimit(
  req: Request,
  maxBytes: number
): Promise<Buffer> {
  const contentLengthHeader = req.headers['content-length'];
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new AppError(
        'Document upload exceeds the 5 MB per-file size limit.',
        400,
        'DOCUMENT_TOO_LARGE'
      );
    }
  }

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      req.removeAllListeners('data');
      req.removeAllListeners('end');
      req.removeAllListeners('error');
      req.resume();
      reject(err);
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        fail(
          new AppError(
            'Document upload exceeds the 5 MB per-file size limit.',
            400,
            'DOCUMENT_TOO_LARGE'
          )
        );
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(Buffer.concat(chunks, totalBytes));
    });

    req.on('error', (err) => {
      fail(err);
    });
  });
}

export async function parseMultipartDocumentRequest(
  req: Request
): Promise<ParsedMultipartUpload> {
  const boundary = extractBoundary(req.headers['content-type']);
  const rawBody = await readRequestStreamWithLimit(req, MAX_MULTIPART_BODY_BYTES);

  const boundaryMarker = Buffer.from(`--${boundary}`);
  const headerSeparator = Buffer.from('\r\n\r\n');

  const fields: Record<string, string> = {};
  let parsedFile: ParsedMultipartUpload['file'];

  let cursor = rawBody.indexOf(boundaryMarker);
  if (cursor === -1) {
    throw new AppError('Malformed multipart request body', 400, 'MALFORMED_MULTIPART');
  }

  while (cursor !== -1) {
    const afterMarker = cursor + boundaryMarker.length;
    // Closing delimiter `--boundary--` ends multipart payload.
    if (
      rawBody.length >= afterMarker + 2 &&
      rawBody[afterMarker] === 0x2d &&
      rawBody[afterMarker + 1] === 0x2d
    ) {
      break;
    }

    let partStart = afterMarker;
    if (
      rawBody.length >= partStart + 2 &&
      rawBody[partStart] === 0x0d &&
      rawBody[partStart + 1] === 0x0a
    ) {
      partStart += 2;
    }

    const nextBoundary = rawBody.indexOf(boundaryMarker, partStart);
    if (nextBoundary === -1) {
      break;
    }

    // Strip the CRLF preceding the next boundary delimiter.
    let partEnd = nextBoundary;
    if (
      partEnd >= partStart + 2 &&
      rawBody[partEnd - 2] === 0x0d &&
      rawBody[partEnd - 1] === 0x0a
    ) {
      partEnd -= 2;
    }

    const headerEnd = rawBody.indexOf(headerSeparator, partStart);
    if (headerEnd !== -1 && headerEnd < partEnd) {
      const headerText = rawBody.subarray(partStart, headerEnd).toString('utf8');
      const contentBuffer = rawBody.subarray(
        headerEnd + headerSeparator.length,
        partEnd
      );
      const { fieldName, fileName, contentType } = parsePartHeaders(headerText);

      if (fileName !== undefined) {
        if (!parsedFile) {
          parsedFile = {
            fieldName,
            originalFileName: fileName,
            mimeType: contentType,
            buffer: contentBuffer,
          };
        }
      } else if (fieldName) {
        fields[fieldName] = contentBuffer.toString('utf8').trim();
      }
    }

    cursor = nextBoundary;
  }

  return {
    fields,
    file: parsedFile,
  };
}
