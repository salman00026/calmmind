// Basic utilities
const $ = (id) => document.getElementById(id);

// Simple speech helper (uses browser Speech Synthesis API if available)
function speakPhase(text) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  // Cancel any currently queued speech so phases don't overlap
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  utterance.pitch = 1;
  synth.speak(utterance);
}

function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
}

/* ========== TAB NAVIGATION ========== */
const tabButtons = document.querySelectorAll(".tab-nav-item");
const tabPanels = document.querySelectorAll(".tab-panel");

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.getAttribute("data-target");
    if (!target) return;

    tabButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    tabPanels.forEach((panel) => {
      const isTarget = panel.id === `tab-${target}`;
      panel.toggleAttribute("hidden", !isTarget);
      panel.classList.toggle("active", isTarget);
    });
  });
});

/* ========== BREATHE TAB LOGIC ========== */
let breatheIntervalId = null;
let breatheCycle = 0;

function updateBreatheState(phase) {
  const circle = $("breathe-circle");
  const text = $("breathe-text");
  if (!circle || !text) return;

  circle.classList.remove("breathe-in", "breathe-out");
  if (phase === "in") {
    circle.classList.add("breathe-in");
    text.textContent = "Inhale";
    speakPhase("Inhale");
  } else if (phase === "hold") {
    text.textContent = "Hold";
    speakPhase("Hold");
  } else if (phase === "out") {
    circle.classList.add("breathe-out");
    text.textContent = "Exhale";
    speakPhase("Exhale");
  } else {
    text.textContent = "Tap Start";
  }
}

function stopBreathingSession(message) {
  if (breatheIntervalId) {
    clearInterval(breatheIntervalId);
    breatheIntervalId = null;
  }
  stopSpeaking();
  updateBreatheState("idle");
  $("breathe-start").disabled = false;
  $("breathe-stop").disabled = true;
  if (message) $("breathe-status").textContent = message;
}

/* ========== JOURNAL TAB LOGIC & STATS STORAGE ========== */
const JOURNAL_KEY = "calmMindJournalEntries";
const STATS_KEY = "calmMindUsageEvents";

// Usage stats helpers
function loadEvents() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("Failed to load stats events", e);
    return [];
  }
}

function saveEvents(events) {
  localStorage.setItem(STATS_KEY, JSON.stringify(events));
}

function logEvent(type, extra = {}) {
  const events = loadEvents();
  events.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2),
    type,
    ts: Date.now(),
    ...extra,
  });
  saveEvents(events);
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("Failed to load journal entries", e);
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(JOURNAL_KEY, JSON.stringify(entries));
}

// Breathe button handlers (after stats so we can log events)
$("breathe-start").addEventListener("click", () => {
  const speedSeconds = parseInt($("breathe-speed").value, 10) || 8;
  const totalCycles = parseInt($("breathe-cycles").value, 10) || 5;

  $("breathe-start").disabled = true;
  $("breathe-stop").disabled = false;
  $("breathe-status").textContent = "Session in progress...";

  let phase = 0; // 0: in, 1: hold, 2: out
  breatheCycle = 0;

  const phaseDuration = (speedSeconds * 1000) / 3;

  updateBreatheState("in");

  breatheIntervalId = setInterval(() => {
    if (phase === 0) {
      updateBreatheState("hold");
      phase = 1;
    } else if (phase === 1) {
      updateBreatheState("out");
      phase = 2;
    } else {
      // completed full cycle
      breatheCycle += 1;
      if (breatheCycle >= totalCycles) {
        logEvent("breathe_session", { cycles: totalCycles, secondsPerCycle: speedSeconds });
        stopBreathingSession("Nice work. Notice how your body feels.");
        return;
      }
      updateBreatheState("in");
      phase = 0;
    }
  }, phaseDuration);
});

$("breathe-stop").addEventListener("click", () => {
  stopBreathingSession("Session stopped. You can start again anytime.");
});

function renderJournalList() {
  const list = $("journal-list");
  const emptyMsg = $("journal-empty-msg");
  list.innerHTML = "";
  const entries = loadEntries().sort((a, b) => b.createdAt - a.createdAt);

  if (!entries.length) {
    emptyMsg.style.display = "block";
    return;
  }
  emptyMsg.style.display = "none";

  entries.forEach((entry) => {
    const li = document.createElement("li");
    li.className = "journal-item";
    li.dataset.id = entry.id;

    const main = document.createElement("div");
    main.className = "journal-item-main";

    const title = document.createElement("div");
    title.className = "journal-item-title";
    title.textContent = entry.title || "Untitled entry";

    const meta = document.createElement("div");
    meta.className = "journal-item-meta";
    const date = new Date(entry.createdAt);
    meta.textContent = date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    main.appendChild(title);
    main.appendChild(meta);

    const mood = document.createElement("div");
    mood.className = "journal-item-mood";
    mood.textContent = entry.mood || "";

    li.appendChild(main);
    li.appendChild(mood);

    li.addEventListener("click", () => {
      $("journal-title").value = entry.title || "";
      $("journal-body").value = entry.body || "";
      selectMoodChip(entry.mood || null);
      $("journal-status").textContent = "Loaded past entry. You can edit and save as new.";
    });

    list.appendChild(li);
  });
}

function selectMoodChip(mood) {
  const chips = document.querySelectorAll("#journal-moods button");
  chips.forEach((chip) => {
    const chipMood = chip.dataset.mood;
    if (chipMood === mood) {
      chip.classList.add("selected");
    } else {
      chip.classList.remove("selected");
    }
  });
}

document.querySelectorAll("#journal-moods button").forEach((chip) => {
  chip.addEventListener("click", () => {
    const isSelected = chip.classList.contains("selected");
    document.querySelectorAll("#journal-moods button").forEach((c) => c.classList.remove("selected"));
    if (!isSelected) {
      chip.classList.add("selected");
    }
  });
});

$("journal-save").addEventListener("click", () => {
  const title = $("journal-title").value.trim();
  const body = $("journal-body").value.trim();
  const selectedMood = document.querySelector("#journal-moods button.selected");
  const mood = selectedMood ? selectedMood.dataset.mood : "";

  if (!title && !body) {
    $("journal-status").textContent = "Try adding at least a few words before saving.";
    return;
  }

  const entries = loadEntries();
  const entry = {
    id: Date.now().toString(36),
    title,
    body,
    mood,
    createdAt: Date.now(),
  };
  entries.push(entry);
  saveEntries(entries);
  renderJournalList();

  logEvent("journal_entry");
  $("journal-status").textContent = "Entry saved. Thank you for checking in with yourself.";
});

$("journal-clear").addEventListener("click", () => {
  $("journal-title").value = "";
  $("journal-body").value = "";
  selectMoodChip(null);
  $("journal-status").textContent = "";
});

$("journal-delete-all").addEventListener("click", () => {
  if (!confirm("Delete all journal entries on this device? This cannot be undone.")) return;
  localStorage.removeItem(JOURNAL_KEY);
  renderJournalList();
  $("journal-status").textContent = "All entries deleted from this device.";
});

renderJournalList();

/* ========== LEARN TAB CONTENT ========== */
const lessons = [
  {
    id: "anxiety-basics",
    tag: "Anxiety",
    icon: "😟",
    title: "What is anxiety trying to do?",
    summary:
      "Anxiety is your brain’s alarm system. It is trying to protect you, but sometimes it rings too loudly or too often.",
    body: [
      "Anxiety is a normal human response. It prepares your body to face challenges (heart racing, quick breathing, tense muscles).",
      "It becomes uncomfortable when the alarm turns on in situations that are not truly dangerous, or when it never fully switches off.",
      "You are not 'weak' or 'broken' for feeling anxious. Your nervous system is doing its best with the information it has.",
      "Skills like slow breathing, grounding, and gentle self‑talk can teach your alarm system that you are safe in this moment.",
    ],
  },
  {
    id: "low-mood",
    tag: "Low mood",
    icon: "🌧️",
    title: "Understanding low mood & depression",
    summary:
      "Low mood is more than sadness. It can affect energy, sleep, motivation, and how you see yourself and the future.",
    body: [
      "Depression can make small tasks feel huge. Getting out of bed, showering, or replying to a message can feel heavy.",
      "Nothing is 'wrong' with you for finding these things hard. Your brain and body are moving through something difficult.",
      "Gentle structure can help: tiny goals, regular meals, short walks, and staying in touch with someone you trust.",
      "Professional help (like therapy, medication, or support groups) can provide extra tools and support. Reaching out is a strong step.",
    ],
  },
  {
    id: "stress",
    tag: "Stress",
    icon: "🔥",
    title: "Your stress bucket",
    summary:
      "Imagine a bucket that fills with everyday stress. When it overflows, small things feel like too much.",
    body: [
      "Each stressor (work, study, family, money, health) adds a bit of water to your 'stress bucket'.",
      "If nothing is draining the bucket, even a tiny extra drop can cause an overflow—snapping at someone, crying, or shutting down.",
      "Healthy outlets (movement, rest, hobbies, talking to someone, boundaries) act like small holes that let water out.",
      "You don’t have to empty the bucket completely. Even small drains can create just enough space to feel a little more in control.",
    ],
  },
  {
    id: "self-compassion",
    tag: "Self‑compassion",
    icon: "💗",
    title: "Being on your own side",
    summary:
      "Many of us speak to ourselves in ways we would never speak to a friend. Self‑compassion means changing that tone.",
    body: [
      "Self‑compassion is not about ignoring problems. It’s about facing them without attacking yourself.",
      "Try asking: 'If a friend felt this way, what would I say to them?' Then offer the same words to yourself.",
      "You are allowed to be human, to make mistakes, and to need rest. None of this makes you less worthy.",
      "Practicing small moments of kindness toward yourself can slowly change how safe it feels to be you.",
    ],
  },
  {
    id: "sleep-basics",
    tag: "Sleep",
    icon: "😴",
    title: "Gentle sleep foundations",
    summary:
      "Sleep is not a switch, it’s more like a dimmer. Small changes in routine can slowly help your body wind down.",
    body: [
      "Your body likes patterns. Going to bed and waking up around the same time helps your internal clock calm down.",
      "Screens and bright light can keep your brain in 'daytime' mode. Dimming lights and reducing screen time before bed can help.",
      "Instead of forcing sleep, try a wind‑down ritual: a warm drink, a short stretch, or reading something light.",
      "If you can’t sleep, being kind to yourself (instead of getting angry) keeps your body more relaxed and makes rest easier.",
    ],
  },
  {
    id: "panic-attacks",
    tag: "Panic",
    icon: "💨",
    title: "When panic shows up",
    summary:
      "Panic attacks feel scary, but they are temporary waves of intense anxiety. They always rise, peak, and fall.",
    body: [
      "Common symptoms include a racing heart, shortness of breath, shaking, and a sense that something terrible is about to happen.",
      "Although it can feel like a heart attack or like you are 'losing control', panic attacks themselves are not dangerous.",
      "Slow breathing, grounding (like the 5‑4‑3‑2‑1 exercise), or focusing on one object can help your body ride out the wave.",
      "If panic attacks are frequent or overwhelming, professional support can teach you deeper tools to understand and manage them.",
    ],
  },
  {
    id: "boundaries",
    tag: "Boundaries",
    icon: "🛑",
    title: "Saying no without guilt",
    summary:
      "Boundaries are ways of protecting your time, energy, and wellbeing. They are acts of respect toward yourself and others.",
    body: [
      "It’s okay to say no, even to people you care about. You are not responsible for managing everyone else’s feelings.",
      "Clear, kind boundaries often sound simple: 'I can’t do that today', or 'I need some quiet time after work.'",
      "When you over‑give, resentment can build. Boundaries allow you to give from a place that feels more genuine and sustainable.",
      "Practicing small boundaries first can make it easier to set bigger ones later.",
    ],
  },
  {
    id: "body-stress",
    tag: "Body",
    icon: "🧠",
    title: "How stress lives in the body",
    summary:
      "Stress is not just in your thoughts. Muscles, breathing, and digestion all react to long periods of pressure.",
    body: [
      "You might notice tight shoulders, headaches, stomach issues, or shallow breathing when stress piles up.",
      "Gentle movement (stretching, walking, shaking out your hands) can help your body release some of that built‑up tension.",
      "Even a few slow breaths can send a 'you are safe' signal to your nervous system.",
      "Listening to your body’s signals early can help you make small adjustments before you reach burnout.",
    ],
  },
  {
    id: "self-esteem",
    tag: "Self‑esteem",
    icon: "🌱",
    title: "Growing self‑worth slowly",
    summary:
      "Self‑esteem is not about believing you are perfect. It’s about trusting that you have value, even when you struggle.",
    body: [
      "Many beliefs about ourselves come from old experiences, not present reality.",
      "Noticing your self‑talk is a first step: would you say those words to a friend?",
      "Small wins matter: finishing a task, reaching out to someone, or taking care of your body are all signs of strength.",
      "You are allowed to celebrate tiny steps without waiting to become a 'better version' of yourself first.",
    ],
  },
  {
    id: "social-anxiety",
    tag: "Social anxiety",
    icon: "🗣️",
    title: "When being around people feels scary",
    summary:
      "Social anxiety can make everyday situations—like talking, eating, or working around others—feel intense and exhausting.",
    body: [
      "You might worry about being judged, saying the wrong thing, or looking strange.",
      "Your body may react with sweating, blushing, shaking, or going blank when you try to speak.",
      "It can help to start small: short exposures like saying hi to a cashier, sending one message, or joining a brief call.",
      "Over time, repeated gentle practice teaches your brain that not every social moment is dangerous.",
    ],
  },
  {
    id: "asking-help",
    tag: "Support",
    icon: "🤝",
    title: "Asking for help",
    summary:
      "Reaching out is a sign of wisdom, not weakness. No one is meant to carry everything alone.",
    body: [
      "You don’t need the perfect words. 'I’m having a hard time' is already enough.",
      "Different types of support exist: friends, family, therapists, helplines, support groups, or online communities.",
      "If one person doesn’t respond how you hoped, it doesn’t mean no one will care. Sometimes it takes a few tries to find the right fit.",
      "You deserve to be heard and supported, exactly as you are right now.",
    ],
  },
];

function renderLessons() {
  const container = $("lesson-grid");
  if (!container) return;
  container.innerHTML = "";

  lessons.forEach((lesson) => {
    const card = document.createElement("article");
    card.className = "lesson-card";

    const tag = document.createElement("div");
    tag.className = "lesson-tag";
    tag.innerHTML = `<span>${lesson.icon}</span> <span>${lesson.tag}</span>`;

    const title = document.createElement("h3");
    title.className = "lesson-title";
    title.textContent = lesson.title;

    const body = document.createElement("p");
    body.className = "lesson-body";
    body.textContent = lesson.summary;

    const expand = document.createElement("p");
    expand.className = "lesson-expand";
    expand.textContent = "Tap to read more";

    // Modal-style expand on click
    card.addEventListener("click", () => {
      logEvent("lesson_read", { lessonId: lesson.id });
      const full = window.open("", "_blank", "width=480,height=640");
      if (!full) return;
      full.document.write(`
        <html>
          <head>
            <title>${lesson.title}</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <style>
              body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 16px; line-height: 1.5; background: #020617; color: #e5e7eb; }
              h1 { font-size: 1.4rem; margin-bottom: 8px; }
              .tag { font-size: 0.8rem; color: #9ca3af; margin-bottom: 10px; }
              p { font-size: 0.95rem; margin: 0 0 8px; }
              button { margin-top: 12px; padding: 8px 16px; border-radius: 999px; border: none; background: #38bdf8; color: #0f172a; font-weight: 600; cursor: pointer; }
            </style>
          </head>
          <body>
            <div class="tag">${lesson.icon} ${lesson.tag}</div>
            <h1>${lesson.title}</h1>
            ${lesson.body.map((para) => `<p>${para}</p>`).join("")}
            <button onclick="window.close()">Close</button>
          </body>
        </html>
      `);
      full.document.close();
    });

    card.appendChild(tag);
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(expand);

    container.appendChild(card);
  });
}

renderLessons();

/* ========== STATS TAB – USAGE OVERVIEW ========== */
function eventsInLastDays(days) {
  const now = Date.now();
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  return loadEvents().filter((e) => e.ts >= cutoff);
}

function computeCounts(events) {
  const counts = {
    breathe: 0,
    journal: 0,
    lesson: 0,
  };
  events.forEach((e) => {
    if (e.type === "breathe_session") counts.breathe += 1;
    if (e.type === "journal_entry") counts.journal += 1;
    if (e.type === "lesson_read") counts.lesson += 1;
  });
  return counts;
}

function renderStats(days) {
  const events = eventsInLastDays(days);
  const counts = computeCounts(events);
  const total = counts.breathe + counts.journal + counts.lesson;

  $("stats-breathe-count").textContent = counts.breathe;
  $("stats-journal-count").textContent = counts.journal;
  $("stats-lesson-count").textContent = counts.lesson;
  $("stats-total-count").textContent = total;

  const lastActivity = $("stats-last-activity");
  if (!events.length) {
    lastActivity.textContent = "No activity recorded yet in this period.";
  } else {
    const latest = new Date(Math.max(...events.map((e) => e.ts)));
    lastActivity.textContent = `Last activity: ${latest.toLocaleString()}`;
  }

  const rangeButtons = document.querySelectorAll("#stats-range .pill");
  rangeButtons.forEach((btn) => {
    const range = parseInt(btn.dataset.range, 10);
    btn.classList.toggle("active", range === days);
  });
}

document.querySelectorAll("#stats-range .pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    const days = parseInt(btn.dataset.range, 10) || 1;
    renderStats(days);
  });
});

// Initialize stats with "Today"
renderStats(1);
