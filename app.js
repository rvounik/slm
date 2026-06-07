/* ===========================================================================
   slm — small language model
   Plain ES5/vanilla JavaScript. No React, no build step, no dependencies.

   What this file does:
     1. Loads model.json (a tiny n-gram / Markov model of English).
     2. Renders a stacked chat in the left pane.
     3. On submit: tokenizes the input, looks words up in the model, and
        predicts a response one word at a time — while narrating every single
        step into the right-hand log pane.

   The whole point is to make the "magic" of a language model visible: it is
   really just counting which words tend to follow which, then sampling the
   next word from those counts. Over and over.
   =========================================================================== */

(function () {
  'use strict';

  /* -- DOM handles -------------------------------------------------------- */
  var conversationEl = document.getElementById('conversation');
  var logEl          = document.getElementById('log');
  var clearLogBtn    = document.getElementById('clearLog');
  var tempSlider     = document.getElementById('temp');
  var tempValue      = document.getElementById('tempValue');

  /* -- State -------------------------------------------------------------- */
  var MODEL = null;                 // the loaded model.json
  var conversationTokens = [];      // every token said so far (context memory)
  var turnCount = 0;
  var busy = false;
  var TEMPERATURE = 0.5;            // 0 = greedy/coherent … 1.2 = wild/odd
                                    // (live-controlled by the slider in the UI)

  // "Connector" words a sentence should not END on — articles, prepositions,
  // conjunctions, pronouns, auxiliaries. Ending on one of these (e.g. "…kind
  // to." or "…discover for.") reads like the reply was cut off, so we never
  // stop right after one and we trim any that are left dangling at the end.
  var NON_TERMINAL = {
    a:1, an:1, the:1, and:1, or:1, but:1, nor:1, so:1, yet:1, if:1, as:1,
    to:1, of:1, in:1, on:1, at:1, by:1, for:1, from:1, with:1, into:1, onto:1,
    about:1, over:1, under:1, than:1, that:1, this:1, these:1, those:1, which:1,
    who:1, whom:1, whose:1, what:1, when:1, while:1, where:1, how:1, why:1,
    because:1, then:1, also:1, even:1, still:1,
    is:1, are:1, was:1, were:1, be:1, been:1, am:1, do:1, does:1, did:1,
    has:1, have:1, had:1, will:1, would:1, can:1, could:1, should:1, may:1,
    might:1, must:1, i:1, you:1, he:1, she:1, it:1, we:1, they:1, my:1, your:1,
    his:1, her:1, its:1, our:1, their:1, more:1, most:1, very:1, just:1, not:1,
    each:1, every:1, both:1, some:1, any:1, no:1
  };
  function isConnector(w) { return NON_TERMINAL[w] === 1; }

  /* =======================================================================
     LOGGING — the right-hand pane. Everything is narrated here.
     Lines are queued and played back with a small delay so it *streams* like
     a model thinking out loud, instead of dumping all at once.
     ======================================================================= */
  var logQueue = [];
  var logPlaying = false;
  var LOG_DELAY = 45;               // ms between log lines

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function timestamp() {
    var d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  // Queue a log line. `cls` is one of: info, step, data, success, warn, muted,
  // header. `html` is true if `text` already contains safe markup.
  function log(text, cls, html) {
    logQueue.push({ text: text, cls: cls || 'info', html: !!html });
  }

  function flushLog(onDone) {
    if (logPlaying) {                       // already draining; just chain
      var check = setInterval(function () {
        if (!logPlaying) { clearInterval(check); if (onDone) onDone(); }
      }, 20);
      return;
    }
    logPlaying = true;
    (function drain() {
      if (logQueue.length === 0) {
        logPlaying = false;
        if (onDone) onDone();
        return;
      }
      var item = logQueue.shift();
      writeLogLine(item);
      setTimeout(drain, LOG_DELAY);
    })();
  }

  function writeLogLine(item) {
    var line = document.createElement('div');
    line.className = 'log-line ' + item.cls;
    var time = '<span class="log-time">' + timestamp() + '</span>';
    if (item.html) {
      line.innerHTML = time + item.text;
    } else {
      line.innerHTML = time + escapeHtml(item.text);
    }
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* =======================================================================
     TOKENISER — must match build-model.js exactly.
     ======================================================================= */
  function tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z'\s]/g, ' ')
      .split(/\s+/)
      .filter(function (t) { return t.length > 0; });
  }

  /* =======================================================================
     PROBABILITY HELPERS
     ======================================================================= */

  // Turn a {word: count} table into a sorted [{word, count, prob}] list.
  function distribution(table) {
    var total = 0, w;
    for (w in table) { if (table.hasOwnProperty(w)) total += table[w]; }
    var list = [];
    for (w in table) {
      if (table.hasOwnProperty(w)) {
        list.push({ word: w, count: table[w], prob: table[w] / total });
      }
    }
    list.sort(function (a, b) { return b.count - a.count; });
    return { list: list, total: total };
  }

  // Sample a word from a distribution, among the top-K candidates, shaped by
  // TEMPERATURE — exactly the idea real models use:
  //   • low temperature  → weights get sharper → almost always the top word
  //     (coherent but repetitive). At ~0 it is pure greedy argmax.
  //   • high temperature → weights flatten out → more adventurous, more odd.
  // We reshape each candidate's weight as count^(1/T). Avoids `forbidden`
  // (used to prevent immediate word repetition).
  function sample(list, k, forbidden) {
    var pool = [];
    for (var i = 0; i < list.length && pool.length < k; i++) {
      if (list[i].word !== forbidden) pool.push(list[i]);
    }
    if (pool.length === 0) pool = list.slice(0, k);

    // Near-zero temperature: deterministic — just take the most probable.
    if (TEMPERATURE <= 0.05) return pool[0];

    var exponent = 1 / TEMPERATURE;
    var weights = [], sum = 0, i2;
    for (i2 = 0; i2 < pool.length; i2++) {
      var wgt = Math.pow(pool[i2].count, exponent);
      weights.push(wgt);
      sum += wgt;
    }
    var r = Math.random() * sum;
    for (i2 = 0; i2 < pool.length; i2++) {
      r -= weights[i2];
      if (r <= 0) return pool[i2];
    }
    return pool[pool.length - 1];
  }

  function temperatureLabel(t) {
    if (t <= 0.05) return 'greedy — always the top word';
    if (t < 0.5)  return 'cautious — strongly favours likely words';
    if (t < 0.9)  return 'balanced';
    return 'adventurous — more variety, more oddness';
  }

  function fmtCandidates(list, k) {
    var parts = [];
    for (var i = 0; i < list.length && i < k; i++) {
      parts.push('"' + list[i].word + '" '
        + (list[i].prob * 100).toFixed(1) + '%'
        + ' (' + list[i].count + ')');
    }
    var more = list.length - k;
    if (more > 0) parts.push('…+' + more + ' more');
    return parts.join('  ·  ');
  }

  /* =======================================================================
     RESPONSE GENERATION — the "forward pass", narrated.
     Returns the response string; pushes log lines along the way.
     ======================================================================= */
  // Back-off lookup: given the recent history, try the highest-order n-gram
  // that has a match and fall back one order at a time. Returns the matched
  // distribution plus a human-readable trace of what was tried.
  //   4-gram  : last 3 words   →  quadgrams["a b c"]
  //   3-gram  : last 2 words   →  trigrams["a b"]
  //   2-gram  : last 1 word    →  bigrams["a"]
  //   1-gram  : nothing        →  sentence-start table
  function lookupNext(history) {
    var n = history.length;
    var w1 = n >= 1 ? history[n - 1] : null;
    var w2 = n >= 2 ? history[n - 2] : null;
    var w3 = n >= 3 ? history[n - 3] : null;
    var trace = [];

    if (w3 && w2 && w1 && MODEL.quadgrams[w3 + ' ' + w2 + ' ' + w1]) {
      return { dist: distribution(MODEL.quadgrams[w3 + ' ' + w2 + ' ' + w1]),
               source: '4-gram ["' + w3 + ' ' + w2 + ' ' + w1 + '"]', order: 4, trace: trace };
    }
    if (w3 && w2 && w1) trace.push('4-gram miss');

    if (w2 && w1 && MODEL.trigrams[w2 + ' ' + w1]) {
      return { dist: distribution(MODEL.trigrams[w2 + ' ' + w1]),
               source: '3-gram ["' + w2 + ' ' + w1 + '"]', order: 3, trace: trace };
    }
    if (w2 && w1) trace.push('3-gram miss');

    if (w1 && MODEL.bigrams[w1]) {
      return { dist: distribution(MODEL.bigrams[w1]),
               source: '2-gram ["' + w1 + '"]', order: 2, trace: trace };
    }
    if (w1) trace.push('2-gram miss');

    return { dist: distribution(MODEL.starts),
             source: 'sentence-start table', order: 1, trace: trace };
  }

  function generateResponse(inputTokens) {
    var TOP_K = 3;
    var MIN_LEN = 6;
    var MAX_LEN = 22;

    log('FORMING RESPONSE', 'header');

    // Context = everything said this conversation + the new input.
    var context = conversationTokens.concat(inputTokens);
    log('Context window holds ' + context.length + ' token(s) of history.', 'info');
    log('Strategy: try 4-gram → back off to 3-gram → 2-gram → sentence starts.', 'info');
    log('Sampling: top-' + TOP_K + ' candidates · temperature ' + TEMPERATURE.toFixed(2)
      + ' (' + temperatureLabel(TEMPERATURE) + ').', 'info');

    var output = [];

    // ---- Pick the seed (the first generated word) -----------------------
    var seed = lookupNext(context);
    log('Seed lookup → ' + seed.source
      + (seed.trace.length ? '  (' + seed.trace.join(' → ') + ')' : ''),
      seed.order === 1 ? 'warn' : 'step');
    if (seed.order === 1) {
      log('No matching context found — falling back to common sentence starters.', 'warn');
    }
    log('  candidates: ' + fmtCandidates(seed.dist.list, TOP_K), 'data');
    var first = sample(seed.dist.list, TOP_K, null);
    log('  picked → "' + first.word + '"  (' + (first.prob * 100).toFixed(1) + '%)', 'success');
    output.push(first.word);

    // ---- Generate the rest, word by word, with back-off -----------------
    var step = 1;
    while (output.length < MAX_LEN) {
      var history = context.concat(output);
      var prevWord = output[output.length - 1];
      var hit = lookupNext(history);

      // If even the bigram dead-ends we land on the start table; that means the
      // last word never began a continuation, so end the sentence naturally.
      if (hit.order === 1 && output.length >= 1) {
        log('Step ' + (step + 1) + ': "' + prevWord + '" has no known successors — ending sentence.', 'muted');
        break;
      }

      var chosen = sample(hit.dist.list, TOP_K, prevWord /* avoid immediate repeat */);
      log('Step ' + (step + 1) + ' · ' + hit.source
        + (hit.trace.length ? '  (' + hit.trace.join(' → ') + ')' : ''), 'step');
      log('  candidates: ' + fmtCandidates(hit.dist.list, TOP_K), 'data');
      log('  picked → "' + chosen.word + '"  (' + (chosen.prob * 100).toFixed(1) + '%)', 'success');
      output.push(chosen.word);
      step++;

      // Natural stop: once we have a reasonable length, allow a chance to end
      // when continuations get thin — but NEVER stop right after a connector
      // word, or the sentence would dangle (e.g. "…kind to.").
      if (output.length >= MIN_LEN && hit.dist.list.length <= 2
          && !isConnector(chosen.word) && Math.random() < 0.5) {
        log('Continuations are sparse and minimum length reached — stopping here.', 'muted');
        break;
      }
    }

    // ---- Trim any dangling connector words off the end -------------------
    // Whatever the reason we stopped (sparse, dead-end, or hit MAX_LEN), make
    // sure the reply doesn't end on a word like "to", "and" or "the".
    var trimmed = 0;
    while (output.length > 1 && isConnector(output[output.length - 1])) {
      output.pop();
      trimmed++;
    }
    if (trimmed > 0) {
      log('Trimmed ' + trimmed + ' dangling connector word'
        + (trimmed === 1 ? '' : 's') + ' so the reply ends on a real word.', 'muted');
    }

    // ---- Assemble into a readable sentence -------------------------------
    var sentence = output.join(' ');
    sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.';

    log('Assembled ' + output.length + ' tokens into a response.', 'info');
    log('RESPONSE READY → "' + sentence + '"', 'success');

    // Remember what we generated so future turns have context.
    conversationTokens = conversationTokens.concat(inputTokens).concat(output);

    return sentence;
  }

  /* =======================================================================
     UI — conversation bubbles & input rows (left pane)
     ======================================================================= */

  function addBubble(text, who, thinking) {
    var b = document.createElement('div');
    b.className = 'bubble ' + (who === 'user' ? 'user' : 'bot') + (thinking ? ' thinking' : '');
    var label = who === 'user' ? 'you' : 'slm';
    b.innerHTML = '<span class="who">' + label + '</span>' + escapeHtml(text);
    conversationEl.appendChild(b);
    conversationEl.scrollTop = conversationEl.scrollHeight;
    return b;
  }

  function addInputRow() {
    var row = document.createElement('div');
    row.className = 'input-row';

    var ta = document.createElement('textarea');
    ta.placeholder = turnCount === 0
      ? 'Type something, e.g. "hello how are you"…'
      : 'Continue the conversation…';
    ta.rows = 1;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Send';

    row.appendChild(ta);
    row.appendChild(btn);
    conversationEl.appendChild(row);
    conversationEl.scrollTop = conversationEl.scrollHeight;
    ta.focus();

    function submit() {
      if (busy) return;
      var text = ta.value.trim();
      if (text === '') { ta.focus(); return; }
      handleSubmit(text, row, ta, btn);
    }

    btn.addEventListener('click', submit);
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    });
    // auto-grow textarea
    ta.addEventListener('input', function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    });

    return { row: row, textarea: ta, button: btn };
  }

  /* =======================================================================
     SUBMIT FLOW
     ======================================================================= */
  function handleSubmit(text, row, ta, btn) {
    busy = true;
    turnCount++;

    // Lock the input row that was just used.
    ta.disabled = true;
    btn.disabled = true;
    btn.textContent = '…';

    // Replace the locked row with a user bubble (keeps the stacked look).
    conversationEl.removeChild(row);
    addBubble(text, 'user');

    // ---- Narrate everything --------------------------------------------
    log('═════════  TURN ' + turnCount + '  ═════════', 'header');
    log('User input received: "' + text + '"', 'info');

    log('TOKENISING', 'header');
    log('Lowercasing, stripping punctuation, splitting on whitespace…', 'info');
    var tokens = tokenize(text);
    log('Produced ' + tokens.length + ' token(s):', 'step');
    log('  [ ' + tokens.map(function (t) { return '"' + t + '"'; }).join(', ') + ' ]', 'data');

    log('LOOKING UP TOKENS IN THE MODEL', 'header');
    var known = 0;
    tokens.forEach(function (t, i) {
      if (MODEL.unigrams[t]) {
        known++;
        var freq = MODEL.unigrams[t];
        var succ = MODEL.bigrams[t] ? Object.keys(MODEL.bigrams[t]).length : 0;
        log('  #' + (i + 1) + ' "' + t + '" — known (seen ' + freq
          + 'x, ' + succ + ' known successor word' + (succ === 1 ? '' : 's') + ')', 'data');
      } else {
        log('  #' + (i + 1) + ' "' + t + '" — UNKNOWN to this ' + MODEL.meta.vocabularySize + '-word model', 'warn');
      }
    });
    log(known + ' of ' + tokens.length + ' token(s) recognised by the model.', 'info');

    // Show a thinking bubble while the log streams.
    var thinkingBubble = addBubble('thinking…', 'bot', true);

    // Do the generation now (synchronously builds log queue + result)…
    var response = generateResponse(tokens);

    // …then stream the log out, and reveal the response when it finishes.
    flushLog(function () {
      thinkingBubble.classList.remove('thinking');
      thinkingBubble.innerHTML = '<span class="who">slm</span>' + escapeHtml(response);
      conversationEl.scrollTop = conversationEl.scrollHeight;

      log('Awaiting next user input…', 'muted');
      flushLog();

      busy = false;
      addInputRow();   // a fresh input appears underneath, ready to continue
    });
  }

  /* =======================================================================
     BOOTSTRAP — load the model, then start.
     ======================================================================= */
  function start() {
    log('BOOTING slm', 'header');
    log('Fetching model.json …', 'info');
    flushLog();

    fetch('model.json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (model) {
        MODEL = model;
        log('Model loaded: "' + model.meta.name + '"', 'success');
        log('  ' + model.meta.vocabularySize + ' unique words · '
          + model.meta.totalWords + ' total words · '
          + model.meta.sentences + ' training sentences', 'data');
        log('  ' + Object.keys(model.bigrams).length + ' bigram · '
          + Object.keys(model.trigrams).length + ' trigram · '
          + Object.keys(model.quadgrams || {}).length + ' quadgram contexts', 'data');
        if (model.meta.sources && model.meta.sources.length) {
          log('  vocabulary sources: curated corpus + ' + model.meta.sources.join(', '), 'data');
        }
        log('Ready. Type a message on the left to begin.', 'info');
        flushLog();

        addBubble('Hi! I\'m slm, a tiny language model. Type anything and watch '
          + 'the right-hand panel to see exactly how I guess my reply, one word '
          + 'at a time.', 'bot');
        addInputRow();
      })
      .catch(function (err) {
        log('Failed to load model.json: ' + err.message, 'warn');
        log('If you opened this file directly (file://), browsers block fetch(). '
          + 'Serve the folder instead, e.g.:  python3 -m http.server', 'warn');
        flushLog();
        addBubble('Could not load the model. See the log on the right — you '
          + 'likely need to run a local web server (e.g. "python3 -m http.server") '
          + 'rather than opening the file directly.', 'bot');
      });
  }

  clearLogBtn.addEventListener('click', function () {
    logEl.innerHTML = '';
    log('Log cleared.', 'muted');
    flushLog();
  });

  // Temperature slider — change it any time; the next reply uses the new value.
  function syncTemp() {
    TEMPERATURE = parseFloat(tempSlider.value);
    tempValue.textContent = TEMPERATURE.toFixed(2);
  }
  tempSlider.addEventListener('input', syncTemp);
  tempSlider.addEventListener('change', function () {
    log('Temperature set to ' + TEMPERATURE.toFixed(2)
      + ' — ' + temperatureLabel(TEMPERATURE) + '.', 'muted');
    flushLog();
  });
  syncTemp();

  start();
})();
