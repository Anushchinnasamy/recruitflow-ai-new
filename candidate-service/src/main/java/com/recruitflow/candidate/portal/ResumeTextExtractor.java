package com.recruitflow.candidate.portal;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.Inflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.springframework.stereotype.Component;

/**
 * Dependency-free resume text extraction for PDF / DOCX / TXT.
 * DOCX is a zip: text lives in word/document.xml (&lt;w:t&gt; runs).
 * PDF: inflate FlateDecode content streams and pull the literal/hex strings shown
 * by Tj/TJ operators - enough for normally generated (non-scanned) resumes.
 */
@Component
public class ResumeTextExtractor {

    public String extract(String fileName, byte[] bytes) {
        String lower = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".txt") || lower.endsWith(".md")) {
            return new String(bytes, StandardCharsets.UTF_8);
        }
        if (lower.endsWith(".docx")) {
            return extractDocx(bytes);
        }
        if (lower.endsWith(".pdf")) {
            return extractPdf(bytes);
        }
        // Sniff by magic bytes when the name is unhelpful.
        if (bytes.length > 4 && bytes[0] == '%' && bytes[1] == 'P') {
            return extractPdf(bytes);
        }
        if (bytes.length > 2 && bytes[0] == 'P' && bytes[1] == 'K') {
            return extractDocx(bytes);
        }
        throw new IllegalArgumentException("Unsupported resume format - upload a PDF, DOCX or TXT file");
    }

    private String extractDocx(byte[] bytes) {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if ("word/document.xml".equals(entry.getName())) {
                    String xml = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
                    StringBuilder sb = new StringBuilder();
                    Matcher m = Pattern.compile("<w:t[^>]*>([^<]*)</w:t>|</w:p>").matcher(xml);
                    while (m.find()) {
                        if (m.group(1) != null) {
                            sb.append(unescapeXml(m.group(1))).append(' ');
                        } else {
                            sb.append('\n');
                        }
                    }
                    return sb.toString().trim();
                }
            }
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not read DOCX resume: " + e.getMessage());
        }
        throw new IllegalArgumentException("Could not read DOCX resume: word/document.xml not found");
    }

    private String extractPdf(byte[] bytes) {
        String raw = new String(bytes, StandardCharsets.ISO_8859_1);
        StringBuilder out = new StringBuilder();
        Matcher streams = Pattern.compile("stream\\r?\\n(.*?)\\r?\\n?endstream", Pattern.DOTALL).matcher(raw);
        while (streams.find()) {
            byte[] streamBytes = streams.group(1).getBytes(StandardCharsets.ISO_8859_1);
            String content = inflate(streamBytes);
            if (content == null) {
                // ReportLab and others use ASCII85Decode + FlateDecode.
                byte[] ascii85 = decodeAscii85(streamBytes);
                if (ascii85 != null) {
                    content = inflate(ascii85);
                }
            }
            if (content == null) {
                content = streams.group(1);
            }
            out.append(pdfTextFromContent(content)).append('\n');
        }
        String text = out.toString().replaceAll("[ \\t]+", " ").trim();
        if (!text.isBlank()) {
            return text;
        }
        // Uncompressed/simple PDFs: literal strings anywhere in the file.
        return pdfTextFromContent(raw).trim();
    }

    private String inflate(byte[] data) {
        for (boolean nowrap : new boolean[] {false, true}) {
            try {
                Inflater inflater = new Inflater(nowrap);
                inflater.setInput(data);
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = inflater.inflate(buf)) > 0) {
                    baos.write(buf, 0, n);
                }
                inflater.end();
                if (baos.size() > 0) {
                    return baos.toString(StandardCharsets.ISO_8859_1);
                }
            } catch (Exception ignored) {
                // try next mode / fall back to raw stream
            }
        }
        return null;
    }

    private byte[] decodeAscii85(byte[] data) {
        try {
            String s = new String(data, StandardCharsets.ISO_8859_1).trim();
            if (s.startsWith("<~")) {
                s = s.substring(2);
            }
            int end = s.indexOf("~>");
            if (end >= 0) {
                s = s.substring(0, end);
            }
            s = s.replaceAll("\\s", "");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            int[] group = new int[5];
            int count = 0;
            for (int i = 0; i < s.length(); i++) {
                char c = s.charAt(i);
                if (c == 'z' && count == 0) {
                    out.write(new byte[4]);
                    continue;
                }
                if (c < '!' || c > 'u') {
                    return null;
                }
                group[count++] = c - '!';
                if (count == 5) {
                    long value = 0;
                    for (int v : group) {
                        value = value * 85 + v;
                    }
                    out.write((int) (value >> 24));
                    out.write((int) (value >> 16));
                    out.write((int) (value >> 8));
                    out.write((int) value);
                    count = 0;
                }
            }
            if (count > 1) {
                for (int i = count; i < 5; i++) {
                    group[i] = 84;
                }
                long value = 0;
                for (int v : group) {
                    value = value * 85 + v;
                }
                for (int i = 0; i < count - 1; i++) {
                    out.write((int) (value >> (24 - i * 8)));
                }
            }
            return out.size() > 0 ? out.toByteArray() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private String pdfTextFromContent(String content) {
        // Manual scan: regex over large TJ arrays can stack-overflow (ReportLab PDFs).
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < content.length()) {
            char c = content.charAt(i);
            if (c == '(') {
                StringBuilder literal = new StringBuilder();
                int depth = 1;
                i++;
                while (i < content.length() && depth > 0) {
                    char ch = content.charAt(i);
                    if (ch == '\\' && i + 1 < content.length()) {
                        literal.append(ch).append(content.charAt(i + 1));
                        i += 2;
                    } else if (ch == '(') {
                        depth++;
                        literal.append(ch);
                        i++;
                    } else if (ch == ')') {
                        depth--;
                        if (depth > 0) {
                            literal.append(ch);
                        }
                        i++;
                    } else {
                        literal.append(ch);
                        i++;
                    }
                }
                sb.append(unescapePdf(literal.toString())).append(' ');
            } else if (c == '<' && i + 1 < content.length() && content.charAt(i + 1) != '<') {
                int close = content.indexOf('>', i);
                if (close > i && close - i < 2000) {
                    String hex = content.substring(i + 1, close);
                    if (hex.matches("[0-9A-Fa-f\\s]+")) {
                        sb.append(decodeHex(hex)).append(' ');
                    }
                    i = close + 1;
                } else {
                    i++;
                }
            } else if (content.startsWith("T*", i) || content.startsWith("Td", i) || content.startsWith("TD", i)) {
                sb.append('\n');
                i += 2;
            } else {
                i++;
            }
        }
        return sb.toString();
    }

    private String decodeHex(String hex) {
        String clean = hex.replaceAll("\\s", "");
        if (clean.length() % 2 == 1) {
            clean += "0";
        }
        byte[] bytes = new byte[clean.length() / 2];
        for (int i = 0; i < bytes.length; i++) {
            bytes[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        if (bytes.length >= 2 && bytes[0] == (byte) 0xFE && bytes[1] == (byte) 0xFF) {
            return new String(bytes, 2, bytes.length - 2, StandardCharsets.UTF_16BE);
        }
        return new String(bytes, StandardCharsets.ISO_8859_1);
    }

    private String unescapePdf(String s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char next = s.charAt(++i);
                switch (next) {
                    case 'n' -> sb.append('\n');
                    case 'r', 't' -> sb.append(' ');
                    case '(', ')', '\\' -> sb.append(next);
                    default -> {
                        if (next >= '0' && next <= '7') {
                            int code = next - '0';
                            for (int k = 0; k < 2 && i + 1 < s.length()
                                    && s.charAt(i + 1) >= '0' && s.charAt(i + 1) <= '7'; k++) {
                                code = code * 8 + (s.charAt(++i) - '0');
                            }
                            sb.append((char) code);
                        } else {
                            sb.append(next);
                        }
                    }
                }
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private String unescapeXml(String s) {
        return s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
            .replace("&apos;", "'").replace("&amp;", "&");
    }
}
