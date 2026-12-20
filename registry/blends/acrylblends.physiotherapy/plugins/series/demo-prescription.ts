/** A tiny valid PDF for the seeded demo series: an invented prescription, ASCII only so byte offsets stay simple. */
export function demoPrescriptionPdf(): Uint8Array {
  const lines = ['Verordnung - Demo', 'Physiotherapie Muster (fiktive Demo-Praxis)', '6 Einheiten Physiotherapie 45 Minuten', 'Alle Angaben sind erfunden.']
  const content = `BT /F1 12 Tf 48 780 Td 18 TL ${lines.map((line, index) => `${index === 0 ? '' : 'T* '}(${line}) Tj`).join(' ')} ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(pdf.length)
    pdf += `${String(index + 1)} 0 obj\n${body}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`
  return new TextEncoder().encode(pdf)
}
