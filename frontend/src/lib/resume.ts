import { canonicalSkill, extractSkillsFromText } from '@/lib/skills'

export type ResumeField = 'name'|'email'|'phone'|'location'|'currentRole'|'yearsExp'|'skills'|'summary'|'linkedin'|'github'|'education'|'companies'
export interface ExtractedResumeProfile {
  name: string | null; email: string | null; phone: string | null; location: string | null
  currentRole: string | null; yearsExp: number | null; skills: string[]; summary: string | null
  linkedin: string | null; github: string | null; education: string[]; companies: string[]
  confidence: Record<ResumeField, number>; sources: Partial<Record<ResumeField,string>>
}
const CITIES=['Chennai','Bengaluru','Bangalore','Hyderabad','Mumbai','Pune','Delhi','New Delhi','Gurugram','Gurgaon','Noida','Kolkata','Ahmedabad','Kochi','Coimbatore','Madurai','Trichy','Salem','Visakhapatnam','Vijayawada','Thiruvananthapuram','Mysuru','Mysore','Jaipur','Indore','Bhopal','Lucknow','Remote']
const ROLES=['Senior Software Engineer','Lead Software Engineer','Principal Software Engineer','Staff Software Engineer','Software Development Engineer','Software Engineer','Backend Engineer','Backend Developer','Frontend Engineer','Frontend Developer','Full-Stack Developer','Full Stack Developer','Full-Stack Engineer','Full Stack Engineer','AI Engineer','GenAI Engineer','Machine Learning Engineer','Data Engineer','Data Scientist','DevOps Engineer','Cloud Engineer','Java Developer','Python Developer','React Developer','Android Developer','iOS Developer','QA Engineer','Product Manager','Business Analyst','UI/UX Designer','System Analyst','Technical Lead']
const HEADINGS=['PROFILE','PROFESSIONAL SUMMARY','SUMMARY','ABOUT ME','OBJECTIVE','SKILLS','TECHNICAL SKILLS','EXPERIENCE','WORK EXPERIENCE','PROJECTS','EDUCATION','CERTIFICATIONS & AWARDS','CERTIFICATIONS','AWARDS']
function cleanText(text:string):string{return text.replace(/\u0000/g,' ').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()}
function titleCase(v:string){return v.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase())}
function sections(lines:string[]){const out=new Map<string,string[]>();let cur='HEADER';out.set(cur,[]);for(const line of lines){const h=line.trim().toUpperCase().replace(/:$/,'');if(HEADINGS.includes(h)){cur=h;if(!out.has(cur))out.set(cur,[])}else out.get(cur)!.push(line)}return out}
function sectionText(m:Map<string,string[]>,names:string[]){for(const n of names){const v=m.get(n);if(v?.length)return v.join(' ').replace(/\s+/g,' ').trim()}return ''}
export function extractResumeProfile(text:string):ExtractedResumeProfile{
 const clean=cleanText(text), lower=clean.toLowerCase(), lines=clean.split(/\r?\n/).map(l=>l.trim()).filter(Boolean), sec=sections(lines), header=(sec.get('HEADER')??[]).join('\n')
 const conf={name:0,email:0,phone:0,location:0,currentRole:0,yearsExp:0,skills:0,summary:0,linkedin:0,github:0,education:0,companies:0} as Record<ResumeField,number>
 const sources:Partial<Record<ResumeField,string>>={}
 const set=(f:ResumeField,c:number,src:string)=>{conf[f]=c;sources[f]=src}
 const email=clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase()??null; if(email)set('email',99,'contact header')
 const phoneRaw=header.match(/(?:\+\d{1,3}[\s-]?)?\d{10}\b/)?.[0]??clean.match(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{5}[\s-]?\d{5}\b/)?.[0]
 const phone=phoneRaw?phoneRaw.replace(/\s+/g,' ').trim():null; if(phone)set('phone',98,'contact header')
 const yearsMatch=clean.match(/(\d+(?:\.\d+)?)\s*\+\s*(?:years?|yrs?)\b/i)||clean.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)(?:\s+of)?\s+(?:professional\s+)?experience\b/i)||clean.match(/(?:experience|exp\.?)\D{0,24}?(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i)
 const yearsExp=yearsMatch?Number(yearsMatch[1]):null; if(yearsExp!=null)set('yearsExp',96,'profile statement')
 const locationLabel=header.match(new RegExp(`\\b(${CITIES.join('|')})\\b`,'i'))?.[1]
 const locationRaw=locationLabel??CITIES.find(c=>new RegExp(`\\b${c.replace(' ','\\s+')}\\b`,'i').test(clean))??null
 const location=locationRaw==='Bangalore'?'Bengaluru':locationRaw; if(location)set('location',locationLabel?98:82,locationLabel?'contact header':'resume text')
 const roleLine=lines[1]?.split(/[·|]/)[0]?.trim()
 const currentRole=(roleLine&&ROLES.find(r=>roleLine.toLowerCase()===r.toLowerCase()))||ROLES.find(r=>lower.includes(r.toLowerCase()))||null
 if(currentRole)set('currentRole',roleLine?.toLowerCase()===currentRole.toLowerCase()?98:84,'headline')
 const withHttps=(v?:string)=>v?(v.startsWith('http')?v:`https://${v}`):null
 const linkedin=withHttps(clean.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s),;]+/i)?.[0]); if(linkedin)set('linkedin',99,'link annotation/contact')
 const github=withHttps(clean.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s),;]+/i)?.[0]); if(github)set('github',99,'link annotation/contact')
 let summary=sectionText(sec,['PROFILE','PROFESSIONAL SUMMARY','SUMMARY','ABOUT ME','OBJECTIVE'])||null
 if(summary)set('summary',97,'profile section'); else {const line=lines.find(l=>l.length>=70&&l.length<=600&&/\b(engineer|developer|experience|building|skilled|speciali[sz]e)/i.test(l)); if(line){summary=line;set('summary',72,'long profile line')}}
 const first=lines[0]; const name=first&&first.length>=3&&first.length<=50&&/^[A-Za-z][A-Za-z .'-]+$/.test(first)&&!/(resume|curriculum|profile|engineer|developer)/i.test(first)?titleCase(first.replace(/\s+/g,' ')):null
 if(name)set('name',98,'first line')
 // Skills: explicit SKILLS section tokens first (preserve unknown), then dictionary scan whole resume.
 const skillSection=sec.get('SKILLS')??sec.get('TECHNICAL SKILLS')??[]
 const ordered:string[]=[]; const add=(v:string)=>{const c=canonicalSkill(v.trim().replace(/\.$/,'')); if(c.length>=2&&c.length<=45&&!ordered.some(x=>x.toLowerCase()===c.toLowerCase()))ordered.push(c)}
 for(const line of skillSection){const body=line.includes(':')?line.slice(line.indexOf(':')+1):line; for(const tok of body.split(/[,;•|]/)){for(const part of (/^(CI\/CD|Swagger\/OpenAPI)$/i.test(tok.trim())?[tok]:tok.split('/')))add(part)}}
 for(const s of extractSkillsFromText(clean))add(s)
 const skills=ordered.slice(0,60); if(skills.length)set('skills',skillSection.length?97:82,skillSection.length?'skills section + dictionary':'dictionary scan')
 const eduLines=sec.get('EDUCATION')??[]; const education=eduLines.length?[eduLines.join(' · ').replace(/\s+/g,' ')]:[]
 if(education.length)set('education',96,'education section')
 const expLines=sec.get('EXPERIENCE')??sec.get('WORK EXPERIENCE')??[]; const companies:string[]=[]
 for(const line of expLines){const m=line.match(/^[^-—|]{2,80}\s*[—-]\s*([A-Z][A-Za-z0-9& .'-]{2,70})$/); if(m&&!companies.includes(m[1].trim()))companies.push(m[1].trim())}
 if(companies.length)set('companies',94,'experience heading')
 return {name,email,phone,location,currentRole,yearsExp,skills,summary,linkedin,github,education,companies,confidence:conf,sources}
}
/** Merge browser + backend/Gemini extractions. Agreement boosts confidence; explicit browser sections win conflicts, longer summary wins, skills union. */
export function mergeResumeExtractions(browser:ExtractedResumeProfile, backend:Partial<ExtractedResumeProfile>|null|undefined, backendProvider?:string|null):ExtractedResumeProfile{
 if(!backend)return browser
 const out={...browser,skills:[...browser.skills],education:[...browser.education],companies:[...browser.companies],confidence:{...browser.confidence},sources:{...browser.sources}}
 const fields=['name','email','phone','location','currentRole','linkedin','github'] as const
 for(const f of fields){const b=backend[f]; if(!b)continue; if(!out[f]){out[f]=b;out.confidence[f]=backendProvider==='gemini'?92:84;out.sources[f]=backendProvider==='gemini'?'Gemini':'backend'}else if(String(out[f]).toLowerCase()===String(b).toLowerCase()){out.confidence[f]=Math.min(99,out.confidence[f]+2);out.sources[f]=`${out.sources[f]??'browser'} + ${backendProvider==='gemini'?'Gemini':'backend'} agree`}}
 if(backend.yearsExp!=null){if(out.yearsExp==null){out.yearsExp=backend.yearsExp;out.confidence.yearsExp=90}else if(out.yearsExp===backend.yearsExp)out.confidence.yearsExp=Math.min(99,out.confidence.yearsExp+2)}
 if(backend.summary&&( !out.summary||backend.summary.length>out.summary.length+80)){out.summary=backend.summary;out.confidence.summary=backendProvider==='gemini'?94:85;out.sources.summary=backendProvider==='gemini'?'Gemini':'backend'}
 for(const s of backend.skills??[]){const c=canonicalSkill(s);if(!out.skills.some(x=>x.toLowerCase()===c.toLowerCase()))out.skills.push(c)}
 if((backend.skills?.length??0)>0)out.confidence.skills=Math.min(99,out.confidence.skills+1)
 for(const e of backend.education??[])if(!out.education.includes(e))out.education.push(e)
 for(const c of backend.companies??[])if(!out.companies.includes(c))out.companies.push(c)
 if(out.education.length)out.confidence.education=Math.max(out.confidence.education,backend.education?.length?94:0)
 if(out.companies.length)out.confidence.companies=Math.max(out.confidence.companies,backend.companies?.length?92:0)
 return out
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
