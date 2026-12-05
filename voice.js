// ==================== VOICE PICKER ====================
/* The reader's own speakText never picks a voice, so wrapping
 * speechSynthesis.speak once covers everything: the per-sentence buttons, the
 * answers, "Read All Aloud" and Speak on tap.
 *
 * Japanese voices only, offline-capable first, remembered in fishing.voiceURI.
 * A stored voice that is no longer installed falls back to Automatic silently. */
(function () {
  const URI_KEY = "fishing.voiceURI";
  const NAME_KEY = "fishing.voiceName";

  const read = (key) => {
    try {
      return localStorage.getItem(key) || "";
    } catch {
      return "";
    }
  };

  const write = (key, value) => {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      /* private mode: the choice just will not persist */
    }
  };

  /* Windows ships Sayaka/Haruka/Ayumi/Ichiro, macOS Kyoko/Otoya. */
  const PREFER = [/sayaka/i, /kyoko/i, /haruka/i, /ayumi/i, /ichiro/i, /otoya/i];

  const isJapanese = (voice) => (voice.lang || "").toLowerCase().startsWith("ja");

  const rank = (voice) => {
    const index = PREFER.findIndex((pattern) => pattern.test(voice.name || ""));
    return index < 0 ? PREFER.length : index;
  };

  function japaneseVoices() {
    const all = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
    return all.filter(isJapanese).sort((a, b) => {
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      const difference = rank(a) - rank(b);
      if (difference !== 0) return difference;
      return (a.name || "").localeCompare(b.name || "");
    });
  }

  /**
   * "Microsoft Sayaka - Japanese (Japan)" is the browser's name for a voice, not
   * a choice anyone reads: drop the language qualifier and the vendor, keep the
   * speaker, and keep the vendor when there is no speaker name (Google).
   */
  function prettyName(voice) {
    let name = (voice.name || "").trim();
    name = name.replace(/\s*[-–—]\s*(Japanese|日本語).*$/i, "").trim();
    name = name.replace(/\s*\(Natural\)$/i, "").replace(/\s+Online\b/gi, "").trim();
    const vendor = name.match(/^(Microsoft|Apple|Google|Amazon|Chrome OS)\s+(.*)$/i);
    if (vendor) {
      const rest = vendor[2].trim();
      name = /[\u3040-\u30ff\u4e00-\u9faf]/.test(rest) ? vendor[1] : rest;
    }
    return voice.localService ? name : name + " (online)";
  }

  let chosen = null;

  function resolve() {
    const stored = read(URI_KEY);
    if (!stored) {
      chosen = null;
      return;
    }
    chosen = japaneseVoices().find((voice) => voice.voiceURI === stored) || null;
  }

  function installWrapper() {
    const synth = window.speechSynthesis;
    if (!synth || synth.__readerVoiceWrapped) return;
    const nativeSpeak = synth.speak.bind(synth);
    synth.speak = function (utterance) {
      try {
        if (chosen && utterance && !utterance.voice) utterance.voice = chosen;
      } catch {
        /* a bad utterance is the caller's problem, not ours */
      }
      return nativeSpeak(utterance);
    };
    synth.__readerVoiceWrapped = true;
  }

  function buildPicker(select) {
    const current = read(URI_KEY);
    select.innerHTML = "";

    const automatic = document.createElement("option");
    automatic.value = "";
    automatic.textContent = "Auto Voice";
    select.appendChild(automatic);

    const voices = japaneseVoices();
    voices.forEach((voice) => {
      const option = document.createElement("option");
      option.value = voice.voiceURI;
      option.textContent = prettyName(voice);
      option.title = voice.name;
      select.appendChild(option);
    });

    select.value = voices.some((voice) => voice.voiceURI === current) ? current : "";
    select.disabled = voices.length === 0;
    select.title = voices.length
      ? "Speech voice"
      : "This browser reports no Japanese voices";
  }

  function mount() {
    const select = document.getElementById("voiceSelect");
    if (!select || select.dataset.ready === "1") return;
    select.onchange = function () {
      const uri = this.value;
      if (!uri) {
        write(URI_KEY, "");
        write(NAME_KEY, "");
        chosen = null;
        return;
      }
      const match = japaneseVoices().find((voice) => voice.voiceURI === uri);
      write(URI_KEY, uri);
      write(NAME_KEY, match ? match.name : "");
      chosen = match || null;
    };
    select.dataset.ready = "1";
    buildPicker(select);
  }

  function refresh() {
    resolve();
    const select = document.getElementById("voiceSelect");
    if (select && select.dataset.ready === "1") buildPicker(select);
  }

  installWrapper();
  refresh();

  const synth = window.speechSynthesis;
  if (synth) {
    synth.addEventListener("voiceschanged", refresh);
    /* Chrome answers with an empty list at first; check again shortly after. */
    window.setTimeout(refresh, 300);
    window.setTimeout(refresh, 1200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  window.voicePicker = {
    refresh,
    voices: japaneseVoices,
    /** The voice the learner chose, or null for Automatic. */
    selected: () => chosen,
  };
})();
