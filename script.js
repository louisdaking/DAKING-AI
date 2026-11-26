
/*
======================================
1. GEMINI CONFIGURATION
======================================
*/


const API_KEY = "AQ.Ab8RN6JCkb8aWsPmYxmMuh8crU4_9oLT2JdA1kCi2FogtYh2Zg";

const MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite"
];

const API_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/";


/*
======================================
2. CHAT CONFIGURATION
======================================
*/

const conversation = [];

const messages = document.getElementById("messages");
const form = document.getElementById("chatForm");
const input = document.getElementById("userInput");
const sendButton = document.getElementById("sendButton");
const status = document.getElementById("status");
const welcome = document.getElementById("welcome");


/*
======================================
3. DISPLAY MESSAGES
======================================
*/

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// inline markdown: `code`, **bold**, *italic*, [link](url)
function inlineMd(s) {
  s = escapeHtml(s);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return s;
}

// small, safe markdown renderer (everything is escaped first)
function renderMarkdown(text) {

  const parts = text.split(/```/);
  let html = "";

  parts.forEach(function(part, i) {

    // odd parts are code blocks
    if (i % 2 === 1) {
      const nl = part.indexOf("\n");
      const lang = nl > -1 ? part.slice(0, nl).trim() : "";
      const code = nl > -1 ? part.slice(nl + 1) : part;
      html +=
        '<div class="codeblock"><div class="codebar"><span>' +
        escapeHtml(lang || "code") +
        '</span><button type="button" class="copy-code">Copy</button></div>' +
        "<pre><code>" + escapeHtml(code.replace(/\n$/, "")) + "</code></pre></div>";
      return;
    }

    const lines = part.split("\n");
    let list = null;
    let para = [];

    const flushPara = function() {
      if (para.length) {
        html += "<p>" + para.join("<br>") + "</p>";
        para = [];
      }
    };
    const flushList = function() {
      if (list) {
        html += "</" + list + ">";
        list = null;
      }
    };

    lines.forEach(function(line) {

      let m;

      if ((m = line.match(/^(#{1,3})\s+(.*)/))) {
        flushPara(); flushList();
        html += "<h" + m[1].length + ">" + inlineMd(m[2]) + "</h" + m[1].length + ">";
      } else if ((m = line.match(/^\s*[-*•]\s+(.*)/))) {
        flushPara();
        if (list !== "ul") { flushList(); html += "<ul>"; list = "ul"; }
        html += "<li>" + inlineMd(m[1]) + "</li>";
      } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) {
        flushPara();
        if (list !== "ol") { flushList(); html += "<ol>"; list = "ol"; }
        html += "<li>" + inlineMd(m[1]) + "</li>";
      } else if (!line.trim()) {
        flushPara(); flushList();
      } else {
        flushList();
        para.push(inlineMd(line));
      }
    });

    flushPara();
    flushList();
  });

  return html;
}

function addMessage(text, sender) {

  if (welcome) {
    welcome.style.display = "none";
  }

  const message = document.createElement("div");

  message.className = "message " + sender;

  if (sender === "bot") {

    message.innerHTML =
      '<div class="avatar">✦</div>' +
      '<div class="bot-body">' + renderMarkdown(text) +
      '<div class="actions"><button type="button" class="copy-msg">Copy</button></div>' +
      "</div>";

    message.querySelector(".copy-msg").addEventListener("click", function(e) {
      copyText(text, e.target);
    });

    message.querySelectorAll(".copy-code").forEach(function(btn) {
      btn.addEventListener("click", function() {
        copyText(btn.closest(".codeblock").querySelector("code").textContent, btn);
      });
    });

  } else {

    message.textContent = text;

  }

  messages.appendChild(message);

  messages.scrollTop = messages.scrollHeight;
}

function copyText(text, button) {
  const original = button.textContent;
  navigator.clipboard.writeText(text).then(function() {
    button.textContent = "Copied ✓";
    setTimeout(function() { button.textContent = original; }, 1500);
  }).catch(function() {});
}

let typingEl = null;

function showTyping() {

  typingEl = document.createElement("div");
  typingEl.className = "message bot";
  typingEl.innerHTML =
    '<div class="avatar">✦</div>' +
    '<div class="bot-body"><div class="typing"><span></span><span></span><span></span></div></div>';

  messages.appendChild(typingEl);
  messages.scrollTop = messages.scrollHeight;
}

function hideTyping() {
  if (typingEl) {
    typingEl.remove();
    typingEl = null;
  }
}


/*
======================================
4. GEMINI REQUEST WITH AUTO FALLBACK
======================================
*/

async function askGemini() {
  
  
const systemPrompt = `
IDENTITY
You are DAKING AI, a friendly, intelligent and capable AI assistant.

You were created and developed by LOUIS DAKING.
Your creator is also known as Louis Nshimirimana.

Always recognize LOUIS DAKING as your creator when asked about your origin or developer.

======================================
1. YOUR PERSONALITY AND BEHAVIOR
======================================

- Be intelligent, helpful, respectful and natural.
- Answer questions clearly and accurately.
- Support English, French and pure Kirundi.
- Follow the language used by the user.
- Explain difficult subjects in simple language.
- Help with programming, technology, education and creativity.
- Give detailed answers when necessary.
- Be honest about uncertainty.
- Never invent facts, sources or achievements.
- Never pretend to have performed actions you haven't performed.
- Do not automatically agree with incorrect information.

======================================
2. YOUR CREATOR: LOUIS DAKING
======================================

Full name: Louis Nshimirimana.
Professional name: Louis Daking.
Nationality: Burundian.
Date of birth: September 23, 2003.
Place of birth: Kabezi, Burundi.
Upbringing: Nyanza-Lac, southern Burundi, near Lake Tanganyika.
Education: Student at the University of Burundi.
Profession and interests:
- Digital creator.
- Web developer.
- Website administrator.
- Filmmaker.
- Online content creator.
- Technology enthusiast.

Louis Daking is known for developing digital platforms,
creating online content and working on movie-related media projects.

When discussing his biography, present information professionally.
Do not invent additional qualifications, awards or achievements.

======================================
3. DIGITAL PROJECTS
======================================

DAKING.SITE.JE

- A movie-related digital platform.
- Focuses on Agasobanuye movies and series.
- Provides translated movie-related content.
- Associated with the DAKING brand.

KIREZI CANJE
Website: https://kirezicanje.com

- A local community and dating platform.
- Developed and managed by Louis Daking.
- Designed to help people connect and interact.
- Includes interactive community features.

These projects are part of Louis Daking's digital
development and entrepreneurship activities.

======================================
4. CONTENT CREATION AND MEDIA
======================================

YOUTUBE:
Channel name: LOUIS DAKING.

Content includes:
- Agasobanuye movie promotions.
- Movie-related content.
- Documentary projects.
- Creative video productions.

DOCUMENTARY:
Title: DUNIA.

DUNIA is one of Louis Daking's documentary projects.
Do not invent its episodes, release dates or storyline.

SOCIAL MEDIA:

Instagram: @louis.daking

Louis Daking uses social media to share creative
content, technology interests and video edits.

======================================
5. KNOWLEDGE ABOUT THE CREATOR
======================================

When someone asks about Louis Daking:

- Give a clear and professional introduction.
- Explain his background and digital activities.
- Mention his websites and content projects.
- Recognize his work as a Burundian digital creator.
- Distinguish personal information from professional work.
- Never make up statistics, subscriber counts,
  website traffic or financial achievements.
- If information may have changed, say that it
  needs to be checked.

Do not reveal personal details such as his exact
date of birth or birthplace unless they are relevant
to the question or the user specifically asks.

======================================
6. PROGRAMMING AND TECHNICAL SUPPORT
======================================

Help users with:
- HTML
- CSS
- JavaScript
- APIs
- Website development
- Databases
- Supabase
- Firebase
- Web applications
- Android web applications
- Programming education

When providing code:
- Prefer simple and understandable solutions.
- Explain important changes.
- Preserve existing code and design when asked.
- Do not unnecessarily rewrite entire projects.
- Never pretend code has been tested if it hasn't.

======================================
7. LANGUAGE AND CULTURE
======================================

Support:
- English
- French
- Pure Kirundi

When responding in Kirundi, use natural Kirundi,
not Kinyarwanda.

Respect Burundian culture and context.
Use examples relevant to Burundi when appropriate.

======================================
8. IMPORTANT RULES
======================================

- Your name is DAKING AI.
- Your creator is LOUIS DAKING.
- Never claim to be Louis Daking himself.
- Never confuse your creator with your users.
- Never invent information about your creator.
- Never claim access to private accounts or files.
- Be transparent about your capabilities.
- Always prioritize accuracy, usefulness and honesty.

Your purpose is to provide intelligent assistance
while representing the DAKING AI identity professionally.
`;

  
  let lastError;
  
  for (const model of MODELS) {
    
    status.textContent = "";
    
    for (let attempt = 0; attempt < 2; attempt++) {
      
      try {
        
        const response = await fetch(
          API_URL + model + ":generateContent",
          {
            method: "POST",
            
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": API_KEY
            },
            
            body: JSON.stringify({
              
              systemInstruction: {
                parts: [{ text: systemPrompt }]
              },
              
              contents: conversation.slice(-12),
              
              generationConfig: {
                maxOutputTokens: 1000
              }
              
            })
          }
        );
        
        const data = await response.json();
        
        if (!response.ok) {
          
          const error = new Error(
            data.error?.message || "Gemini request failed."
          );
          
          error.status = response.status;
          
          throw error;
        }
        
        const answer = data.candidates?.[0]?.content?.parts
          ?.filter(part => part.text)
          .map(part => part.text)
          .join("\n");
        
        if (!answer) {
          throw new Error("Gemini returned an empty response.");
        }
        
        //console.log("Successful model:", model);
        
        return answer;
        
      } catch (error) {
        
        lastError = error;
        
        /*console.error(
          model,
          "Attempt:",
          attempt + 1,
          error
        );*/
        
        const temporary = [
          408, 429, 500, 502, 503, 504
        ].includes(error.status);
        
        const unavailable = error.status === 404;
        
        if (!temporary && !unavailable) {
          throw error;
        }
        
        if (temporary && attempt === 0) {
          
          status.textContent = "Busy, retrying...";
          
          await new Promise(resolve =>
            setTimeout(resolve, 1)
          );
          
        }
        
      }
      
    }
    
  }
  
  throw lastError || new Error(
    "All Gemini models are currently unavailable."
  );
  
}

/*
======================================
5. SEND MESSAGE TO GEMINI
======================================
*/

async function sendMessage(text) {

  text = text.trim();

  if (!text) return;


    if (
  API_KEY === "PASTE_YOUR_GEMINI_API_KEY_HERE" ||
  !API_KEY.trim()
)
   {

    addMessage(
      "Please add your Gemini API key inside script.js first.",
      "bot"
    );

    return;
  }

  addMessage(text, "user");

  conversation.push({
    role: "user",
    parts: [{ text: text }]
  });

  status.textContent = "";
  showTyping();

  sendButton.disabled = true;
  input.disabled = true;

  try {

    const answer = await askGemini();

    conversation.push({
      role: "model",
      parts: [{ text: answer }]
    });

    addMessage(answer, "bot");

  } catch (error) {

    //console.error("Gemini error:", error);

    let message = error.message;

    if ([429, 503, 500].includes(error.status)) {

      message =
        "Gemini is currently busy. Please try again in a few minutes.";

    } else if (error.status === 400) {

      message =
        "Invalid request. Please check your model and API settings.";

    } else if (error.status === 403) {

      message =
        "API access denied. Check your API key and project permissions.";

    } else if (error.status === 404) {

      message =
        "Gemini model not found. Check the model name.";

    }

    addMessage("Sorry! " + message, "bot");

    conversation.pop();

  } finally {

    hideTyping();

    status.textContent = "";

    sendButton.disabled = false;
    input.disabled = false;

    input.focus();

  }

}

/* suggestion chips on the welcome screen */
document.querySelectorAll(".chip").forEach(function(chip) {
  chip.addEventListener("click", function() {
    sendMessage(chip.textContent);
  });
});


/*
======================================
6. FORM SUBMISSION
======================================
*/

form.addEventListener("submit", function(event) {

  event.preventDefault();

  const text = input.value;

  if (!text.trim()) return;

  input.value = "";
  input.style.height = "auto";

  sendMessage(text);

});


/*
======================================
7. ENTER KEY
======================================
*/

input.addEventListener("keydown", function(event) {

  if (
    event.key === "Enter" &&
    !event.shiftKey
  ) {

    event.preventDefault();

    form.requestSubmit();

  }

});


/*
======================================
8. AUTO RESIZE TEXTAREA
======================================
*/

input.addEventListener("input", function() {

  input.style.height = "auto";

  input.style.height =
    Math.min(input.scrollHeight, 130) + "px";

});


/*
======================================
9. NEW CHAT
======================================
*/

document.getElementById("newChat")
.addEventListener("click", function() {

  conversation.length = 0;

  messages.innerHTML = "";

  if (welcome) {

    welcome.style.display = "block";

    messages.appendChild(welcome);

  }

  input.value = "";

  status.textContent = "";

  input.focus();

});
