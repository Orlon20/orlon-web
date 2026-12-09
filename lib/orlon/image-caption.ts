/**
 * A Commons file name as a caption people can read: "File:DSC_0042 Red
 * panda (Ailurus fulgens) 2019-05-01 128.jpg" -> "Red panda (Ailurus
 * fulgens)". When too little is left, the subject that was searched for.
 */
export function cleanCaption(title: string, query: string) {
  const text = title
    .replace(/^File:/i, "")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\b(?:DSC|IMG|DSCF|DSCN|PXL|P|CIMG|SAM|GOPR)[-_ ]?\d{2,}\b/gi, " ")
    .replace(/\b\d{4}[-.]\d{2}[-.]\d{2}\b/g, " ")
    .replace(/\b\d{3,}\b/g, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+-\s+|\s+-$|^-\s+/g, " ")
    .replace(/\s+\d{1,2}$/, "")
    .replace(/\s{2,}/g, " ")
    .trim()
  const letters = (text.match(/\p{L}/gu) ?? []).length
  if (letters < 4) return query.charAt(0).toUpperCase() + query.slice(1)
  return text.slice(0, 90)
}
