// ------------------------------
// API Providers
// ------------------------------
const Providers = {
  // Free public API (no key). Sanskrit guaranteed; translations may vary.
  vedic: {
    name: "VedicScriptures",
    base: "https://vedicscriptures.github.io/api/gita",
    async getMeta() {
      // Some mirrors expose chapters list; fall back to known structure
      // 18 chapters with standard verse counts (approx for randomization).
      return [
        47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78,
      ];
    },
    async getVerse(ch, sl) {
      const url = `https://vedicscriptures.github.io/slok/${ch}/${sl}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error("Vedic API failed");
      const data = await r.json();
      // Normalize fields
      return {
        chapter: ch,
        verse: sl,
        skt: data.slok || "",
        // Some responses include 'transliteration' / 'meaning'; if not, we add a short fallback.
        tr: (
          data.tej?.ht ||
          data.siva?.et ||
          data.siva?.ht ||
          data.chinmay?.et ||
          ""
        ).trim(),
      };
    },
  },

  // BhagavadGita.io (rich translations). Needs API key.
  bgio: {
    name: "BhagavadGita.io",
    base: "https://api.bhagavadgita.io/v2",
    async getMeta(apiKey) {
      const r = await fetch(`${this.base}/chapters?api_key=${apiKey}`);
      if (!r.ok) throw new Error("BG.io chapters failed");
      const chapters = await r.json();
      // returns [{chapter_number, verses_count, ...}]
      return chapters
        .sort((a, b) => a.chapter_number - b.chapter_number)
        .map((c) => c.verses_count);
    },
    async getVerse(ch, sl, apiKey) {
      const r = await fetch(
        `${this.base}/chapters/${ch}/verses/${sl}?api_key=${apiKey}`
      );
      if (!r.ok) throw new Error("BG.io verse failed");
      const v = await r.json();
      // v.text (sanskrit), v.transliteration, v.translations[...] etc.
      const english =
        (v.translations?.find((t) => /english/i.test(t.language)) || {})
          .description || "";
      const hindi =
        (v.translations?.find((t) => /hindi/i.test(t.language)) || {})
          .description || "";
      return {
        chapter: ch,
        verse: sl,
        skt: v.text || v.transliteration || "",
        tr: english || hindi || "",
      };
    },
  },
};

// ------------------------------
// Local fallback translations (short, readable)
// ------------------------------
const LOCAL_FALLBACKS = [
  {
    ch: 2,
    sl: 47,
    skt: "karmaṇy-evādhikāras te mā phaleṣu kadācana",
    tr: "Focus on your actions; let go of results.",
  },
  {
    ch: 6,
    sl: 26,
    skt: "yato yato niścarati manaś cañcalam",
    tr: "Wherever the mind wanders, gently bring it back.",
  },
  {
    ch: 18,
    sl: 66,
    skt: "sarva-dharmān parityajya mām ekaṃ śaraṇaṃ vraja",
    tr: "Surrender to the Divine; do not fear.",
  },
];

// Simple keyword → affirmation map
const AFFIRMATIONS = [
  {
    k: /study|focus|exam|learn/i,
    a: "I return to my task with calm attention.",
  },
  { k: /fear|anxi|worry|panic/i, a: "I breathe, trust, and act with courage." },
  {
    k: /fail|result|marks|job/i,
    a: "I honour effort today; outcomes will follow.",
  },
  {
    k: /love|relationship|alone/i,
    a: "I am worthy of love, patience, and kindness.",
  },
  {
    k: /angry|anger|jealous|greed/i,
    a: "I choose restraint; I respond, I don’t react.",
  },
  { k: /.*/, a: "I walk my path with Krishna’s grace." },
];

// ------------------------------
// UI helpers
// ------------------------------
const $ = (s) => document.querySelector(s);
const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1800);
};

function pickAffirmation(text) {
  const item = AFFIRMATIONS.find((x) => x.k.test(text)) || AFFIRMATIONS.at(-1);
  return item.a;
}

function render({ ch, sl, skt, tr }, aff) {
  $("#ref").textContent = `Bhagavad Gita ${ch}.${sl}`;
  $("#skt").textContent = skt || "(Sanskrit unavailable)";
  $("#tr").textContent = tr || "—";
  $("#affirm").textContent = aff;
  $("#result").classList.remove("hidden");
}

// ------------------------------
// Core: get a random verse from the chosen provider
// ------------------------------
async function getRandomLiveVerse(provider, apiKey) {
  // Get per-chapter verse counts
  const counts =
    provider === Providers.bgio
      ? await Providers.bgio.getMeta(apiKey)
      : await Providers.vedic.getMeta();

  const ch = 1 + Math.floor(Math.random() * counts.length);
  const max = counts[ch - 1] || 47;
  const sl = 1 + Math.floor(Math.random() * max);

  return provider === Providers.bgio
    ? await Providers.bgio.getVerse(ch, sl, apiKey)
    : await Providers.vedic.getVerse(ch, sl);
}

async function generate(fromText) {
  const useBgIo = $("#useBhagavadGitaIo").checked;
  const key = $("#gitaApiKey").value.trim();

  try {
    const v = await getRandomLiveVerse(
      useBgIo ? Providers.bgio : Providers.vedic,
      key
    );
    const aff = pickAffirmation(fromText);
    render({ ch: v.chapter, sl: v.verse, skt: v.skt, tr: v.tr }, aff);
  } catch (e) {
    // Fallback local
    const f =
      LOCAL_FALLBACKS[Math.floor(Math.random() * LOCAL_FALLBACKS.length)];
    const aff = pickAffirmation(fromText);
    render({ ch: f.ch, sl: f.sl, skt: f.skt, tr: f.tr }, aff);
    toast("Using offline fallback (API unavailable).");
    console.error(e);
  }
}

// ------------------------------
// Events
// ------------------------------
$("#btn-generate").addEventListener("click", () => {
  const txt = $("#problem").value.trim();
  if (!txt) return toast("Please write a worry first.");
  generate(txt);
});

$("#btn-random").addEventListener("click", () => generate("random"));

$("#btn-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(
      `${$("#ref").textContent}\n${$("#skt").textContent}\n${
        $("#tr").textContent
      }\nAffirmation: ${$("#affirm").textContent}`
    );
    toast("Copied ✅");
  } catch {
    toast("Copy failed");
  }
});
