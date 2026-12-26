import { extractSkillsFromText } from '@/lib/skills'

export interface ExtractedResumeProfile {
  name: string | null
  phone: string | null
  location: string | null
  currentRole: string | null
  yearsExp: number | null
  skills: string[]
  summary: string | null
  linkedin: string | null
  github: string | null
}

const CITIES = [
  'Chennai', 'Bengaluru', 'Bangalore', 'Hyderabad', 'Mumbai', 'Pune', 'Delhi', 'New Delhi', 'Gurugram', 'Gurgaon',
  'Noida', 'Kolkata', 'Ahmedabad', 'Kochi', 'Coimbatore', 'Madurai', 'Trichy', 'Salem', 'Visakhapatnam',
  'Vijayawada', 'Thiruvananthapuram', 'Mysuru', 'Mysore', 'Jaipur', 'Indore', 'Bhopal', 'Lucknow', 'Remote',
]
const ROLES = [
  'Senior Software Engineer', 'Lead Software Engineer', 'Principal Software Engineer', 'Staff Software Engineer',
  'Software Development Engineer', 'Software Engineer', 'Backend Engineer', 'Backend Developer',
  'Frontend Engineer', 'Frontend Developer', 'Full-Stack Developer', 'Full Stack Developer',
  'Full-Stack Engineer', 'Full Stack Engineer', 'AI Engineer', 'GenAI Engineer', 'Machine Learning Engineer',
  'Data Engineer', 'Data Scientist', 'DevOps Engineer', 'Cloud Engineer', 'Java Developer',
  'Python Developer', 'React Developer', 'Android Developer', 'iOS Developer', 'QA Engineer',
  'Product Manager', 'Business Analyst', 'UI/UX Designer', 'System Analyst', 'Technical Lead',
]

function cleanText(text: string): string {
  return text
    .replace(/\u0000/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function extractResumeProfile(text: string): ExtractedResumeProfile {
  const clean = cleanText(text)
  const lower = clean.toLowerCase()
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  const yearsMatch =
    clean.match(/(\d+(?:\.\d+)?)\s*\+\s*(?:years?|yrs?)\b/i) ||
    clean.match(/(?:experience|exp\.?)\D{0,24}?(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i) ||
    clean.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)(?:\s+of)?\s+(?:professional\s+)?experience\b/i) ||
    clean.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i)

  const locationLabel = clean.match(/(?:location|based in|current location)\s*[:\-]?\s*([A-Za-z][A-Za-z .]{1,40})/i)?.[1]
  const location =
    CITIES.find((c) => locationLabel?.toLowerCase().includes(c.toLowerCase())) ??
    CITIES.find((c) => new RegExp(`\\b${c.replace(' ', '\\s+')}\\b`, 'i').test(clean)) ??
    null

  const roleLabel = clean.match(/(?:current role|designation|title|role)\s*[:\-]\s*([^\n|•]{3,70})/i)?.[1]?.trim()
  const currentRole =
    (roleLabel && ROLES.find((r) => roleLabel.toLowerCase().includes(r.toLowerCase()))) ||
    ROLES.find((r) => lower.includes(r.toLowerCase())) ||
    (roleLabel && roleLabel.length <= 60 ? roleLabel : null)

  const phoneRaw = clean.match(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{5}[\s-]?\d{5}\b/)?.[0]
    ?? clean.match(/\+\d{1,3}[\s-]?\d[\d\s-]{7,14}\d/)?.[0]
  const phone = phoneRaw ? phoneRaw.replace(/\s+/g, ' ').trim() : null

  const linkedinMatch = clean.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s),;]+/i)?.[0]
  const githubMatch = clean.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s),;]+/i)?.[0]
  const withHttps = (v?: string) => (v ? (v.startsWith('http') ? v : `https://${v}`) : null)

  let summary: string | null = null
  const summarySection = clean.match(
    /(?:professional summary|summary|profile summary|profile|about me|objective)\s*[:\-]?\s*\n?([\s\S]{40,700}?)(?=\n\s*(?:skills|technical skills|experience|work experience|education|projects|certifications)\b|\n\n|$)/i,
  )?.[1]
  if (summarySection) summary = summarySection.replace(/\s+/g, ' ').trim().slice(0, 600)
  if (!summary) {
    const line = lines.find(
      (l) => l.length >= 70 && l.length <= 420 && /\b(engineer|developer|experience|building|skilled|speciali[sz]e)/i.test(l),
    )
    if (line) summary = line
  }

  const first = lines[0]
  const name =
    first && first.length >= 3 && first.length <= 50 && /^[A-Za-z][A-Za-z .'-]+$/.test(first) &&
    !/(resume|curriculum|profile|engineer|developer)/i.test(first)
      ? first.replace(/\s+/g, ' ')
      : null

  return {
    name,
    phone,
    location: location === 'Bangalore' ? 'Bengaluru' : location,
    currentRole,
    yearsExp: yearsMatch ? Number(yearsMatch[1]) : null,
    skills: extractSkillsFromText(clean),
    summary,
    linkedin: withHttps(linkedinMatch),
    github: withHttps(githubMatch),
  }
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream(format))
      return new Uint8Array(await new Response(stream).arrayBuffer())
    } catch {
      // try next format
    }
  }
  return null
}

function latin1(bytes: Uint8Array): string {
  // Manual byte->char mapping: TextDecoder('iso-8859-1') is really windows-1252
  // in browsers and would corrupt compressed PDF stream bytes.
  let out = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return out
}

function unescapePdfLiteral(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c !== '\\' || i + 1 >= s.length) {
      out += c
      continue
    }
    const next = s[++i]
    if (next === 'n') out += '\n'
    else if (next === 'r' || next === 't') out += ' '
    else if (next >= '0' && next <= '7') {
      let code = next.charCodeAt(0) - 48
      for (let k = 0; k < 2 && i + 1 < s.length && s[i + 1] >= '0' && s[i + 1] <= '7'; k++) {
        code = code * 8 + (s[++i].charCodeAt(0) - 48)
      }
      out += String.fromCharCode(code)
    } else out += next
  }
  return out
}

function decodePdfHex(hex: string, cmap: Map<string, string>): string {
  const clean = hex.replace(/\s/g, '')
  if (cmap.size) {
    // Glyph codes are usually 2 bytes when a ToUnicode CMap exists.
    let out = ''
    for (let i = 0; i + 4 <= clean.length; i += 4) {
      out += cmap.get(clean.slice(i, i + 4).toUpperCase()) ?? ''
    }
    if (out.trim()) return out
  }
  const bytes = new Uint8Array(Math.floor(clean.length / 2))
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.slice(2))
  }
  return latin1(bytes)
}

function parseToUnicode(content: string, cmap: Map<string, string>) {
  for (const m of content.matchAll(/<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4,})>/g)) {
    const uni = m[2]
    let value = ''
    for (let i = 0; i + 4 <= uni.length; i += 4) value += String.fromCharCode(parseInt(uni.slice(i, i + 4), 16))
    cmap.set(m[1].toUpperCase(), value)
  }
  for (const m of content.matchAll(/<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4})>/g)) {
    const start = parseInt(m[1], 16)
    const end = parseInt(m[2], 16)
    const base = parseInt(m[3], 16)
    if (end - start > 512) continue
    for (let code = start; code <= end; code++) {
      cmap.set(code.toString(16).toUpperCase().padStart(4, '0'), String.fromCharCode(base + code - start))
    }
  }
}

function pdfTextFromContent(content: string, cmap: Map<string, string>): string {
  let out = ''
  const tokenRe =
    /\[(?:[^\]]*)\]\s*TJ|\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*Tj|\bT\*|\bTd\b|\bTD\b/g
  for (const m of content.matchAll(tokenRe)) {
    const token = m[0]
    if (token === 'T*' || token === 'Td' || token === 'TD') {
      out += '\n'
    } else if (m[1] != null) {
      out += `${decodePdfHex(m[1], cmap)} `
    } else {
      for (const part of token.matchAll(/\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)/g)) {
        if (part[0].startsWith('(')) out += unescapePdfLiteral(part[0].slice(1, -1))
        else if (part[1] != null) out += decodePdfHex(part[1], cmap)
        else if (part[2] != null && Number(part[2]) < -120) out += ' '
      }
      out += ' '
    }
  }
  return out
}

async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const raw = latin1(bytes)
  const cmap = new Map<string, string>()
  const contents: string[] = []
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  for (const m of raw.matchAll(streamRe)) {
    const streamBytes = Uint8Array.from(m[1], (c) => c.charCodeAt(0) & 0xff)
    const inflated = await inflate(streamBytes)
    const content = inflated ? latin1(inflated) : m[1]
    contents.push(content)
    if (content.includes('beginbfchar') || content.includes('beginbfrange')) parseToUnicode(content, cmap)
  }
  let text = contents.map((c) => pdfTextFromContent(c, cmap)).join('\n')
  if (!text.trim()) text = pdfTextFromContent(raw, cmap)
  return cleanText(text)
}

async function extractPdfTextWithPdfJs(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: bytes.slice() })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo)
      const content = await page.getTextContent()
      let text = ''
      let lastY: number | null = null
      for (const item of content.items) {
        if (!('str' in item)) continue
        const y = Array.isArray(item.transform) ? Number(item.transform[5]) : null
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n'
        text += item.str
        if (item.hasEOL) text += '\n'
        else if (item.str && !item.str.endsWith(' ')) text += ' '
        if (y !== null) lastY = y
      }
      try {
        const annotations = await page.getAnnotations()
        for (const annotation of annotations) {
          if (annotation.url) text += `\n${annotation.url}`
        }
      } catch {
        // Link annotations are optional; visible text is enough.
      }
      pages.push(text)
      page.cleanup()
    }
    return cleanText(pages.join('\n'))
  } finally {
    await task.destroy().catch(() => undefined)
  }
}

async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLength))
    const dataStart = offset + 30 + nameLength + extraLength
    const data = bytes.slice(dataStart, dataStart + compressedSize)
    if (name === 'word/document.xml') {
      const xmlBytes = method === 8 ? await inflate(data) : data
      if (!xmlBytes) return ''
      const xml = new TextDecoder().decode(xmlBytes)
      return cleanText(
        xml
          .replace(/<w:tab[^>]*\/>/g, ' ')
          .replace(/<w:br[^>]*\/>/g, '\n')
          .replace(/<\/w:p>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'").replace(/&amp;/g, '&'),
      )
    }
    offset = dataStart + compressedSize
  }
  return ''
}

/** Browser-side resume text extraction so PDF/DOCX work even when the backend is offline. */
export async function extractResumeText(file: File): Promise<string> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const name = file.name.toLowerCase()
    if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
      return cleanText(new TextDecoder().decode(bytes))
    }
    if (name.endsWith('.pdf') || latin1(bytes.slice(0, 4)) === '%PDF') {
      try {
        const text = await extractPdfTextWithPdfJs(bytes)
        if (text.replace(/\s/g, '').length >= 40) return text
      } catch {
        // Fall through to the lightweight parser for unusual PDFs.
      }
      return extractPdfText(bytes)
    }
    if (name.endsWith('.docx') || (bytes[0] === 0x50 && bytes[1] === 0x4b)) return extractDocxText(bytes)
  } catch {
    return ''
  }
  return ''
}
