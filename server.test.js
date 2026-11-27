const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const JSZip = require("jszip");
const { app, extractZip, processFile, redactSecrets } = require("./server");

let server;
let baseUrl;

test.before(async () => {
  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("redacts common credentials in extracted project text", () => {
  const result = redactSecrets('API_KEY="secret-value"\nAuthorization: Bearer abc.def');
  assert.doesNotMatch(result, /secret-value|abc\.def/);
  assert.match(result, /\[REDACTED\]/);
});

test("reads supported text files and rejects binary text uploads", async () => {
  const result = await processFile({
    originalname: "app.js",
    size: 15,
    buffer: Buffer.from('const API_KEY = "private";')
  });
  assert.equal(result.kind, "text");
  assert.ok(result.content.includes('const API_KEY = "[REDACTED]"'));

  await assert.rejects(processFile({
    originalname: "app.js",
    size: 3,
    buffer: Buffer.from([0, 1, 2])
  }), /not a readable text file/);
});

test("inspects project ZIPs and excludes dependencies and environment secrets", async () => {
  const zip = new JSZip();
  zip.file("src/app.js", 'console.log("hello");');
  zip.file(".env", "API_KEY=never-send-this");
  zip.file("node_modules/package/index.js", "ignored");
  const result = await extractZip(await zip.generateAsync({ type: "nodebuffer" }));

  assert.match(result.content, /src\/app\.js/);
  assert.match(result.content, /console\.log/);
  assert.doesNotMatch(result.content, /never-send-this|node_modules/);
});

test("bounds ZIP decompression even when archive size metadata is understated", async () => {
  const zip = new JSZip();
  zip.file("src/oversized.js", "x".repeat(5 * 1024 * 1024 + 128));
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 }
  });

  for (let offset = 0; offset < buffer.length - 4; offset += 1) {
    const signature = buffer.readUInt32LE(offset);
    if (signature === 0x04034b50) buffer.writeUInt32LE(1, offset + 22);
    if (signature === 0x02014b50) buffer.writeUInt32LE(1, offset + 24);
  }

  await assert.rejects(extractZip(buffer), /expands beyond safe processing limits/);
});

test("upload endpoint analyzes multiple attachments in one request", async () => {
  const zip = new JSZip();
  zip.file("src/index.js", "export const answer = 42;");
  const archive = await zip.generateAsync({ type: "nodebuffer" });
  const form = new FormData();
  form.append("files", new Blob([archive], { type: "application/zip" }), "project.zip");
  form.append("files", new Blob(["Readme contents"], { type: "text/plain" }), "notes.txt");
  const response = await fetch(`${baseUrl}/api/upload`, { method: "POST", body: form });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.files.length, 2);
  assert.match(result.context, /src\/index\.js/);
  assert.match(result.context, /Readme contents/);
});

test("extracts readable DOCX text", async () => {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Document text for analysis</w:t></w:r></w:p></w:body></w:document>');
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const result = await processFile({ originalname: "notes.docx", size: buffer.length, buffer });
  assert.match(result.content, /Document text for analysis/);
});

test("rejects malformed PDFs with a clear upload error", async () => {
  await assert.rejects(processFile({
    originalname: "notes.pdf",
    size: 12,
    buffer: Buffer.from("not a PDF file")
  }), /could not be read as a PDF/);
});

test("serves the chat and syntax highlighter without exposing project files", async () => {
  const page = await fetch(`${baseUrl}/`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /DAKING AI/);
  assert.match(html, /id="imageButton"/);
  assert.match(page.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  const highlighter = await fetch(`${baseUrl}/vendor/highlight.min.js`);
  assert.equal(highlighter.status, 200);
  assert.match(highlighter.headers.get("content-type"), /javascript/);
  assert.equal((await fetch(`${baseUrl}/server.js`)).status, 404);
});

test("upload endpoint returns image data and enforces supported file types", async () => {
  const form = new FormData();
  form.append("files", new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }), "photo.png");
  const response = await fetch(`${baseUrl}/api/upload`, { method: "POST", body: form });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.files[0].kind, "image");
  assert.equal(result.files[0].image.mimeType, "image/png");

  const unsupported = new FormData();
  unsupported.append("files", new Blob(["data"]), "payload.exe");
  const rejected = await fetch(`${baseUrl}/api/upload`, { method: "POST", body: unsupported });
  assert.equal(rejected.status, 415);
});

test("AI endpoints clearly report missing server credentials", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Hello" }] }] })
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /GEMINI_API_KEY/);

    const image = await fetch(`${baseUrl}/api/images`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "A landscape" })
    });
    assert.equal(image.status, 503);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("API routes limit repeated requests from the same client", async () => {
  const responses = [];
  for (let index = 0; index < 35; index += 1) {
    responses.push(await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    }));
  }
  const limited = responses.find(response => response.status === 429);
  assert.ok(limited);
  assert.match(limited.headers.get("retry-after"), /^\d+$/);
});
