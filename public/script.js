const conversation = [];
const pendingFiles = [];
let projectContext = "";
let typingEl = null;
let sending = false;
let contextImages = [];
let imageMode = false;
let pendingUserMessage = null;

const messages = document.getElementById("messages");
const form = document.getElementById("chatForm");
const input = document.getElementById("userInput");
const sendButton = document.getElementById("sendButton");
const attachButton = document.getElementById("attachButton");
const imageButton = document.getElementById("imageButton");
const fileInput = document.getElementById("fileInput");
const attachmentList = document.getElementById("attachmentList");
const status = document.getElementById("status");
const welcome = document.getElementById("welcome");
const newChatButton = document.getElementById("newChat");

const allowedExtensions = new Set(
  "zip pdf docx txt md html htm css js mjs cjs jsx ts tsx json jsonc xml yaml yml toml ini cfg conf csv sql py java go rs php rb sh bat vue svelte scss sass less svg png jpg jpeg webp"
    .split(" ")
);
const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_FILES = 10;

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

function renderMarkdown(text) {
  const parts = text.split(/```/);
  let html = "";

  parts.forEach((part, index) => {
    if (index % 2 === 1) {
      const newline = part.indexOf("\n");
      const language = newline > -1 ? part.slice(0, newline).trim() : "";
      const code = newline > -1 ? part.slice(newline + 1) : part;
      const languageClass = /^[a-z0-9_+-]{1,30}$/i.test(language)
        ? ` class="language-${language}"`
        : "";
      html += `<div class="codeblock"><div class="codebar"><span>${escapeHtml(language || "code")}</span><button type="button" class="copy-code">Copy</button></div><pre><code${languageClass}>${escapeHtml(code.replace(/\n$/, ""))}</code></pre></div>`;
      return;
    }

    let list = "";
    let paragraph = [];
    const flushParagraph = () => {
      if (paragraph.length) {
        html += `<p>${paragraph.join("<br>")}</p>`;
        paragraph = [];
      }
    };
    const flushList = () => {
      if (list) {
        html += `</${list}>`;
        list = "";
      }
    };

    part.split("\n").forEach(line => {
      let match;
      if ((match = line.match(/^(#{1,3})\s+(.*)/))) {
        flushParagraph();
        flushList();
        html += `<h${match[1].length}>${inlineMd(match[2])}</h${match[1].length}>`;
      } else if ((match = line.match(/^\s*[-*•]\s+(.*)/))) {
        flushParagraph();
        if (list !== "ul") {
          flushList();
          html += "<ul>";
          list = "ul";
        }
        html += `<li>${inlineMd(match[1])}</li>`;
      } else if ((match = line.match(/^\s*\d+[.)]\s+(.*)/))) {
        flushParagraph();
        if (list !== "ol") {
          flushList();
          html += "<ol>";
          list = "ol";
        }
        html += `<li>${inlineMd(match[1])}</li>`;
      } else if (!line.trim()) {
        flushParagraph();
        flushList();
      } else {
        flushList();
        paragraph.push(inlineMd(line));
      }
    });
    flushParagraph();
    flushList();
  });
  return html;
}

function addMessage(text, sender, attachments = []) {
  if (welcome) welcome.style.display = "none";
  const message = document.createElement("div");
  message.className = `message ${sender}`;

  if (sender === "bot") {
    message.innerHTML = `<div class="avatar">✦</div><div class="bot-body">${renderMarkdown(text)}<div class="actions"><button type="button" class="copy-msg">Copy</button></div></div>`;
    message.querySelector(".copy-msg").addEventListener("click", event => {
      copyText(text, event.currentTarget);
    });
    message.querySelectorAll(".copy-code").forEach(button => {
      button.addEventListener("click", () => {
        copyText(button.closest(".codeblock").querySelector("code").textContent, button);
      });
    });
    if (window.hljs) {
      message.querySelectorAll("pre code").forEach(block => window.hljs.highlightElement(block));
    }
  } else {
    message.textContent = text;
    if (attachments.length) {
      const list = document.createElement("div");
      list.className = "message-attachments";
      list.textContent = `Attached: ${attachments.join(", ")}`;
      message.appendChild(list);
    }
  }

  messages.appendChild(message);
  messages.scrollTop = messages.scrollHeight;
  return message;
}

function addImageResult(image, caption) {
  if (welcome) welcome.style.display = "none";
  const message = document.createElement("div");
  message.className = "message bot";
  message.innerHTML = '<div class="avatar">✦</div><div class="bot-body"><div class="image-result"></div></div>';
  const result = message.querySelector(".image-result");
  const imageUrl = `data:${image.mimeType};base64,${image.data}`;
  if (caption) {
    const text = document.createElement("p");
    text.textContent = caption;
    result.appendChild(text);
  }
  const picture = document.createElement("img");
  picture.src = imageUrl;
  picture.alt = caption || "Image generated by DAKING AI";
  result.appendChild(picture);
  const download = document.createElement("a");
  download.href = imageUrl;
  const extension = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" }[image.mimeType] || "png";
  download.download = `daking-ai-image.${extension}`;
  download.textContent = "Download image";
  result.appendChild(download);
  messages.appendChild(message);
  messages.scrollTop = messages.scrollHeight;
}

async function copyText(text, button) {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied ✓";
  } catch {
    button.textContent = "Copy failed";
  }
  setTimeout(() => { button.textContent = original; }, 1500);
}

function showTyping(label = "") {
  typingEl = document.createElement("div");
  typingEl.className = "message bot";
  typingEl.innerHTML = '<div class="avatar">✦</div><div class="bot-body"><div class="typing"><span></span><span></span><span></span></div></div>';
  if (label) {
    const message = document.createElement("span");
    message.textContent = label;
    typingEl.querySelector(".bot-body").appendChild(message);
  }
  messages.appendChild(typingEl);
  messages.scrollTop = messages.scrollHeight;
}

function hideTyping() {
  if (typingEl) {
    typingEl.remove();
    typingEl = null;
  }
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function fileExtension(name) {
  const index = name.lastIndexOf(".");
  return index < 0 ? "" : name.slice(index + 1).toLowerCase();
}

function renderAttachments(progress) {
  attachmentList.replaceChildren();
  attachmentList.hidden = pendingFiles.length === 0 && progress == null;

  pendingFiles.forEach((file, index) => {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";
    const name = document.createElement("span");
    name.className = "attachment-name";
    name.textContent = `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "attachment-remove";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.textContent = "×";
    remove.disabled = sending;
    remove.addEventListener("click", () => {
      pendingFiles.splice(index, 1);
      renderAttachments();
    });
    chip.append(name, remove);
    attachmentList.appendChild(chip);
  });

  if (progress != null) {
    const meter = document.createElement("progress");
    meter.className = "upload-progress";
    meter.max = 100;
    meter.value = progress;
    meter.setAttribute("aria-label", "Upload progress");
    attachmentList.appendChild(meter);
  }
}

function addFiles(files) {
  for (const file of files) {
    if (pendingFiles.length >= MAX_FILES) {
      showStatus(`You can attach up to ${MAX_FILES} files at a time.`, true);
      break;
    }
    if (!allowedExtensions.has(fileExtension(file.name))) {
      showStatus(`${file.name} has an unsupported file type.`, true);
      continue;
    }
    if (file.size > MAX_FILE_SIZE) {
      showStatus(`${file.name} exceeds the 8 MB per-file limit.`, true);
      continue;
    }
    if (pendingFiles.some(existing => existing.name === file.name && existing.size === file.size)) continue;
    pendingFiles.push(file);
  }
  fileInput.value = "";
  renderAttachments();
}

function uploadFiles(files) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/upload");
    request.responseType = "json";
    request.upload.addEventListener("progress", event => {
      if (event.lengthComputable) renderAttachments(Math.round(event.loaded / event.total * 100));
    });
    request.addEventListener("load", () => {
      const result = request.response;
      if (request.status >= 200 && request.status < 300) resolve(result);
      else reject(new Error(result?.error || `Upload failed (${request.status}).`));
    });
    request.addEventListener("error", () => reject(new Error("Upload failed. Check your connection and try again.")));
    request.addEventListener("abort", () => reject(new Error("Upload was cancelled.")));
    const data = new FormData();
    files.forEach(file => data.append("files", file, file.name));
    request.send(data);
  });
}

async function readJsonResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function isImageRequest(text) {
  const prompt = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /\b(generate|create|draw|make|illustrate|design|paint|produce|genere|cree|dessine|fais|peins)\b.{0,100}\b(image|picture|photo|photograph|portrait|illustration|artwork|logo|wallpaper|poster|affiche)\b|\b(image|picture|photo|photograph|portrait|illustration|artwork|logo|wallpaper|poster)\b.{0,80}\b(generate|create|draw|make|illustrate)\b|\b(?:i want|i need|please make|please create|can you make|could you create|can you generate)\b.{0,80}\b(image|picture|photo|photograph|portrait|illustration|artwork|logo|wallpaper|poster)\b|\b(shushanya|nkora|kora)\b.{0,60}\b(ifoto|ishusho|logo)\b/i.test(prompt);
}

function currentConversationContents() {
  let start = conversation.length;
  let totalText = 0;
  for (let index = conversation.length - 1; index >= Math.max(0, conversation.length - 24); index -= 1) {
    const messageLength = conversation[index].parts.reduce(
      (sum, part) => sum + (typeof part.text === "string" ? part.text.length : 0),
      0
    );
    if (totalText + messageLength > 1_800_000 && start < conversation.length) break;
    totalText += messageLength;
    start = index;
  }
  const contents = conversation.slice(start).map(message => ({
    role: message.role,
    parts: message.parts.filter(part => typeof part.text === "string")
  }));
  const latestUserTurn = [...contents].reverse().find(message => message.role === "user");
  if (latestUserTurn) {
    latestUserTurn.parts.push(...contextImages.map(image => ({ inlineData: image })));
  }
  return contents;
}

async function submitMessage(text, files) {
  let uploadedFiles = [];
  if (files.length) {
    showStatus("Uploading and analyzing attachments…");
    const result = await uploadFiles(files);
    uploadedFiles = result.files || [];
    const combinedContext = [projectContext, result.context].filter(Boolean).join("\n\n");
    projectContext = combinedContext.length > 120_000
      ? `[Earlier upload context omitted to fit the context limit.]\n${combinedContext.slice(-119_900)}`
      : combinedContext;
    const newImages = uploadedFiles.filter(file => file.image).map(file => file.image);
    if (newImages.length) contextImages = newImages;
    pendingFiles.length = 0;
    renderAttachments();
  }

  const prompt = text.trim() || "Please analyze the attached file(s), explain what they contain, and answer using their actual contents.";
  const fileNames = uploadedFiles.map(file => file.name);
  pendingUserMessage = addMessage(prompt, "user", fileNames);
  conversation.push({ role: "user", parts: [{ text: prompt }] });

  if (imageMode || isImageRequest(prompt)) {
    showStatus("Generating image…");
    showTyping("Generating image…");
    const result = await readJsonResponse(await fetch("/api/images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt })
    }));
    hideTyping();
    addImageResult(result.image, result.caption);
    conversation.push({ role: "model", parts: [{ text: result.caption || "Image generated and shown in the conversation." }] });
    contextImages = result.image.data.length <= 8_000_000 ? [result.image] : [];
    pendingUserMessage = null;
    return;
  }

  showStatus("");
  showTyping();
  const result = await readJsonResponse(await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: currentConversationContents(), projectContext })
  }));
  conversation.push({ role: "model", parts: [{ text: result.answer }] });
  hideTyping();
  addMessage(result.answer, "bot");
  pendingUserMessage = null;
}

document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    input.value = chip.textContent;
    form.requestSubmit();
  });
});

attachButton.addEventListener("click", () => fileInput.click());
imageButton.addEventListener("click", () => {
  imageMode = !imageMode;
  imageButton.classList.toggle("active", imageMode);
  imageButton.setAttribute("aria-pressed", String(imageMode));
  showStatus(imageMode ? "Image generation mode is on. Describe the image you want." : "");
  input.focus();
});
fileInput.addEventListener("change", () => addFiles([...fileInput.files]));

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (sending) return;
  const text = input.value;
  const files = [...pendingFiles];
  if (!text.trim() && !files.length) return;
  if (imageMode && !text.trim()) {
    showStatus("Describe the image you want to generate.", true);
    input.focus();
    return;
  }

  sending = true;
  sendButton.disabled = true;
  attachButton.disabled = true;
  imageButton.disabled = true;
  newChatButton.disabled = true;
  input.disabled = true;
  renderAttachments();
  showStatus("");

  try {
    await submitMessage(text, files);
    input.value = "";
    input.style.height = "auto";
    showStatus("");
  } catch (error) {
    hideTyping();
    showStatus(error.message || "The request failed. Please try again.", true);
    if (pendingUserMessage) {
      pendingUserMessage.remove();
      pendingUserMessage = null;
      if (conversation.at(-1)?.role === "user") conversation.pop();
      if (welcome && !messages.querySelector(".message")) welcome.style.display = "block";
    }
  } finally {
    sending = false;
    sendButton.disabled = false;
    attachButton.disabled = false;
    imageButton.disabled = false;
    newChatButton.disabled = false;
    input.disabled = false;
    imageMode = false;
    imageButton.classList.remove("active");
    imageButton.setAttribute("aria-pressed", "false");
    renderAttachments();
    input.focus();
  }
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 130)}px`;
});

document.getElementById("newChat").addEventListener("click", () => {
  conversation.length = 0;
  projectContext = "";
  contextImages = [];
  imageMode = false;
  imageButton.classList.remove("active");
  imageButton.setAttribute("aria-pressed", "false");
  pendingUserMessage = null;
  pendingFiles.length = 0;
  messages.replaceChildren();
  if (welcome) {
    welcome.style.display = "block";
    messages.appendChild(welcome);
  }
  input.value = "";
  input.style.height = "auto";
  showStatus("");
  renderAttachments();
  input.focus();
});
