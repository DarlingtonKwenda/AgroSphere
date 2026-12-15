const CONTRACT_TITLE = 'Farmer contract';

const CONTRACT_PARAGRAPHS = [
  'This contract is between the farmer named below and the farm office.',
  'The farmer agrees to give a true name, national ID, phone number, and farm location.',
  'The farmer agrees to supply crops through this office and to accept the crop price published by the office on the day of buying.',
  'The farmer agrees that inputs given by the office are for the registered farm.',
  'The office agrees to keep this registration and this signed contract.',
  'The office agrees to pay the farmer for crop that is weighed and recorded, and to record inputs given to the farmer.',
  'By signing, the farmer confirms they have read this contract and agree to it.',
];

function escapePdfText(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(text, width = 88) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function jpegSize(buffer) {
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    const length = buffer.readUInt16BE(offset + 2);
    offset += 2 + length;
  }
  return { width: 480, height: 140 };
}

function imageObject(jpeg) {
  if (!jpeg || jpeg.length < 4) return null;
  const size = jpegSize(jpeg);
  return {
    size,
    body: Buffer.concat([
      Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${size.width} /Height ${size.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
      jpeg,
      Buffer.from('\nendstream'),
    ]),
  };
}

function pageObject(contentsId, images) {
  const image = images.length
    ? ` /XObject << ${images.map((item) => `/${item.name} ${item.id} 0 R`).join(' ')} >>`
    : '';
  return Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentsId} 0 R /Resources << /Font << /F1 5 0 R >>${image} >> >>`);
}

function streamObject(commands) {
  const stream = Buffer.from(commands.join('\n'));
  return Buffer.concat([
    Buffer.from(`<< /Length ${stream.length} >>\nstream\n`),
    stream,
    Buffer.from('\nendstream'),
  ]);
}

function fitBox(size, maxW, maxH) {
  const scale = Math.min(maxW / size.width, maxH / size.height);
  return {
    width: Math.max(40, Math.round(size.width * scale)),
    height: Math.max(40, Math.round(size.height * scale)),
  };
}

function signatureBuffer(value) {
  const text = String(value || '');
  const base64 = text.includes(',') ? text.slice(text.indexOf(',') + 1) : text;
  if (!base64) return null;
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  return buffer;
}

function pdfDocument(objectBodies) {
  const chunks = [Buffer.from('%PDF-1.4\n')];
  const offsets = [0];
  let length = chunks[0].length;
  objectBodies.forEach((body, index) => {
    offsets.push(length);
    const head = Buffer.from(`${index + 1} 0 obj\n`);
    const tail = Buffer.from('\nendobj\n');
    chunks.push(head, body, tail);
    length += head.length + body.length + tail.length;
  });
  let trailer = `xref\n0 ${objectBodies.length + 1}\n`;
  trailer += '0000000000 65535 f \n';
  for (let index = 1; index < offsets.length; index += 1) {
    trailer += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  trailer += `trailer\n<< /Size ${objectBodies.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`;
  chunks.push(Buffer.from(trailer));
  return Buffer.concat(chunks);
}

function buildContractPdf(row) {
  const name = `${row.first_name || ''} ${row.surname || ''}`.trim() || row.farmer_name || row.farmer_code || 'Farmer';
  const details = [
    `Farmer: ${name}`,
    `Farmer code: ${row.farmer_code || '-'}`,
    `National ID: ${row.national_id || '-'}`,
    `Phone: ${row.cell_number || '-'}`,
    `Place: ${[row.ward, row.city, row.province].filter(Boolean).join(', ') || '-'}`,
    `Signed: ${String(row.signed_at || row.created_at || '').replace('T', ' ').slice(0, 16)}`,
    `Recorded by: ${row.officer_name || '-'}`,
  ];
  const lines = [CONTRACT_TITLE, '', ...details, ''];
  CONTRACT_PARAGRAPHS.forEach((paragraph) => {
    lines.push(...wrapLine(paragraph));
    lines.push('');
  });

  const pictures = [
    ['Farmer signature', imageObject(signatureBuffer(row.signature_jpeg)), 240, 72],
    ['Farmer photo', imageObject(signatureBuffer(row.photo_jpeg)), 180, 180],
  ].filter((item) => item[1]);

  const commands = ['BT', '/F1 16 Tf'];
  let y = 800;
  lines.forEach((line, index) => {
    const size = index === 0 ? 18 : 11;
    commands.push(`/F1 ${size} Tf`);
    commands.push(`1 0 0 1 48 ${y} Tm (${escapePdfText(line)}) Tj`);
    y -= index === 0 ? 26 : 14;
  });
  commands.push('ET');

  const drawn = [];
  pictures.forEach(([label, image, maxW, maxH]) => {
    const room = y - 40;
    if (room < 64) return;
    const box = fitBox(image.size, maxW, Math.min(maxH, room - 18));
    const imageName = `Im${drawn.length + 1}`;
    y -= 16;
    commands.push('BT', '/F1 11 Tf', `1 0 0 1 48 ${y} Tm (${escapePdfText(label)}) Tj`, 'ET');
    y -= box.height + 4;
    commands.push(`q ${box.width} 0 0 ${box.height} 48 ${y} cm /${imageName} Do Q`);
    y -= 8;
    drawn.push(image);
  });

  const objects = [
    null,
    null,
    null,
    streamObject(commands),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ];
  const images = drawn.map((image, index) => {
    objects.push(image.body);
    return { name: `Im${index + 1}`, id: objects.length };
  });
  objects[2] = pageObject(4, images);
  objects[0] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  return pdfDocument(objects);
}

const GROUP_PARAGRAPHS = [
  'This contract is between the company named below and the farmers registered in this cluster.',
  'The contract stays with the cluster leader. The leader signs for the group.',
  'A farmer joins this contract by being registered in the cluster.',
  'The farmers agree to supply crops through this cluster and to accept the crop price published by the office on the day of buying.',
  'The office agrees to keep this cluster list and this signed contract, and to pay for crop that is weighed and recorded.',
  'By signing, the cluster leader confirms the group has been told about this contract and agrees to it.',
];

function buildClusterContractPdf(row, members = []) {
  const lines = [
    'Cluster contract',
    '',
    `Company: ${row.company || '-'}`,
    `Cluster: ${row.cluster_name || '-'}`,
    `Cluster leader: ${row.leader_name || '-'}`,
    `Place: ${[row.ward, row.city].filter(Boolean).join(', ') || '-'}`,
    `Signed: ${String(row.signed_at || row.created_at || '').replace('T', ' ').slice(0, 16) || '-'}`,
    `Recorded by: ${row.officer_name || '-'}`,
    '',
  ];
  GROUP_PARAGRAPHS.forEach((paragraph) => {
    lines.push(...wrapLine(paragraph));
    lines.push('');
  });
  if (members.length) {
    lines.push(`Farmers on this contract (${members.length}):`);
    members.slice(0, 18).forEach((farmer) => {
      const name = `${farmer.first_name || ''} ${farmer.surname || ''}`.trim();
      lines.push(...wrapLine(`${farmer.farmer_code || '-'}  ${name}`));
    });
    if (members.length > 18) lines.push(`and ${members.length - 18} more`);
    lines.push('');
  }

  const pictures = [
    ['Cluster leader signature', imageObject(signatureBuffer(row.signature_jpeg)), 240, 72],
  ].filter((item) => item[1]);

  const commands = ['BT', '/F1 16 Tf'];
  let y = 800;
  lines.forEach((line, index) => {
    if (y < 150) return;
    const size = index === 0 ? 18 : 11;
    commands.push(`/F1 ${size} Tf`);
    commands.push(`1 0 0 1 48 ${y} Tm (${escapePdfText(line)}) Tj`);
    y -= index === 0 ? 26 : 14;
  });
  commands.push('ET');

  const drawn = [];
  pictures.forEach(([label, image, maxW, maxH]) => {
    const room = y - 40;
    if (room < 64) return;
    const box = fitBox(image.size, maxW, Math.min(maxH, room - 18));
    const imageName = `Im${drawn.length + 1}`;
    y -= 16;
    commands.push('BT', '/F1 11 Tf', `1 0 0 1 48 ${y} Tm (${escapePdfText(label)}) Tj`, 'ET');
    y -= box.height + 4;
    commands.push(`q ${box.width} 0 0 ${box.height} 48 ${y} cm /${imageName} Do Q`);
    y -= 8;
    drawn.push(image);
  });

  const objects = [
    null,
    null,
    null,
    streamObject(commands),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ];
  const images = drawn.map((image, index) => {
    objects.push(image.body);
    return { name: `Im${index + 1}`, id: objects.length };
  });
  objects[2] = pageObject(4, images);
  objects[0] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  return pdfDocument(objects);
}

module.exports = { buildContractPdf, buildClusterContractPdf, signatureBuffer, CONTRACT_PARAGRAPHS, CONTRACT_TITLE, GROUP_PARAGRAPHS };
