# slm — small language model

A tiny, dependency-free web app that **shows how a language model works** by
predicting a reply one word at a time and narrating every step.

It deliberately is *not* a smart chatbot. The point is to make the "magic"
visible: under the hood it's just counting which words tend to follow which,
then sampling the next word from those counts — the same core idea as a real
large language model, only with plain counts instead of billions of neural
weights.

![layout: title on top, conversation left, verbose log right](#)

---

## Running it

The app loads `model.json` with `fetch()`, and browsers block `fetch()` when
you open a file directly (`file://`). So you need to serve the folder over HTTP.
Any static server works; the simplest is Python's built-in one:

```bash
cd path/to/slm
python3 -m http.server
```

Then open the URL it prints — usually:

> **http://localhost:8000/**

(You can pass a port, e.g. `python3 -m http.server 8765`, then visit
`http://localhost:8765/`.)

> `localhost` just means "this computer," so the browser talks to the server
> running on your own machine. The server keeps running until you stop it with
> `Ctrl+C` or close the terminal.

### Other ways to serve it
Any of these work too, if you don't have/want Python:

```bash
npx serve            # Node
php -S localhost:8000 # PHP
```

---

## How to use it

1. Type a message in the field on the **left** (e.g. `hello how are you`).
2. Click **Send** (or press **Enter**; **Shift+Enter** makes a new line).
3. The input locks and becomes a "you" bubble; the model's reply appears below.
4. A fresh input box appears underneath so you can **continue the conversation**.
5. Watch the **right panel** — it logs everything: tokenisation, model lookups,
   candidate words with probabilities, and which word it picked at each step.

Good things to try: `tell me about the weather`, `what is a language model`,
`i love reading books`, or even nonsense like `zzz qqq` (watch it fall back to
common sentence starters).

### The temperature slider

The **temperature** control in the header changes how the next word is chosen,
exactly like the `temperature` setting on a real LLM:

- **Low / "coherent"** (toward 0) — the model almost always picks the *most
  probable* next word. Replies are steadier and more sensible, but more
  repetitive. At `0.00` it is fully deterministic (greedy).
- **High / "wild"** (toward 1.2) — the probabilities flatten, so less likely
  words get a real chance. Replies are more varied and surprising — and more
  odd. The log notes the temperature in use on every turn.

Slide it mid-reply if you like; the next message uses the new value.

---

## How it works

It's an **n-gram (Markov) model**:

- During the (one-off) build step, a corpus of plain English sentences is read
  and turned into count tables:
  - **unigrams** — how often each word appears
  - **bigrams** — for each word, which words followed it, and how often
  - **trigrams** — for each *pair* of words, which word followed
  - **quadgrams** — for each *triple* of words, which word followed
  - **starts** — which words tend to begin a sentence
- At runtime the app:
  1. **tokenises** your input (lowercase, strip punctuation, split on spaces),
  2. looks up the recent words of the conversation using **back-off** (below),
  3. turns the counts into **probabilities**,
  4. **samples** the next word from the top few candidates,
  5. repeats from the new word until a sentence forms.

### Back-off (why replies read more naturally)

At each step the model tries the **highest-order match it has** and falls back
one level at a time until something matches:

> **4-gram** (last 3 words) → **3-gram** (last 2) → **2-gram** (last 1) → **sentence starts**

A 4-gram match reproduces a longer, faithful run from the corpus, so sentences
hang together better. When there's no 4-gram for the current context it backs
off to a 3-gram, and so on — which means it almost never dead-ends, and unknown
input still produces a sensible reply. The right-hand log shows the back-off
chain at every step (e.g. `4-gram miss → 3-gram ["the weather"]`).

Trade-off worth knowing: higher-order matches are more *coherent* but more
*deterministic* — when the corpus only ever followed a phrase one way, every
reply to that phrase will be the same. More corpus = more variety.

It keeps a little conversation context across turns, so each reply is seeded by
what was said before.

---

## Project files

| File             | Purpose                                                        |
|------------------|---------------------------------------------------------------|
| `index.html`     | Page shell: title header + 50/50 split panes                  |
| `styles.css`     | Dark, ChatGPT/Claude-style theme; both panes scroll           |
| `app.js`         | All runtime logic: tokeniser, lookups, generation, logging    |
| `model.json`     | The "model" — the n-gram count tables                         |
| `build-model.js` | One-off **Node** script that generates `model.json`           |
| `sources/*.txt`  | Public-domain text fed in for vocabulary breadth (build input) |

> Only `build-model.js` uses Node. The app itself is plain ES5/vanilla
> JavaScript — **no React, no bundler, no `node_modules`.**

---

## Changing the model

There are two ways to feed the model, and they serve different jobs:

**1. The curated corpus (its "voice").** Edit the `CORPUS` array in
`build-model.js` — ordinary conversational English works best. These sentences
are weighted heavily (`CONVO_WEIGHT`), so they dominate normal chat.

**2. Vocabulary breadth (public-domain books).** Drop any plain-text file into
the `sources/` folder and it's folded in automatically on the next build. This
is how the model reaches a large vocabulary: a single Project Gutenberg novel
adds several thousand unique words *in real sentence order*. The bundled model
uses *Pride and Prejudice* to reach **~6,000 words**.

> Why books and not a dictionary? A word list has no word-*order* information,
> so it can't teach "what follows what" — it would add words the model could
> never actually use. Running text is what an n-gram model learns from.

Either way, regenerate and reload:

```bash
node build-model.js     # rebuilds model.json from CORPUS + sources/*.txt
```

The build prints a summary (vocabulary, sentence counts, file size). Books are
trained at weight 1 and the curated corpus at `CONVO_WEIGHT` (default 6), so the
chatty voice survives while the books fill in the long tail of rare words.
Singleton quadgrams from the books are pruned to keep `model.json` a reasonable
size (~3 MB) — rarer words simply back off to trigrams/bigrams.

**Tip — for *less odd* replies, add more *sentences*, not more *words*.** A rare
new word usually has only one continuation in the data, so the model is forced
to copy it and then jump to an unrelated sentence (that jump is what reads as
"odd"). More sentences that re-use the words you already have give each context
several continuations, so it drifts less. Aim to raise the *words ÷ unique
words* ratio (printed by `build-model.js`), not just the vocabulary size.

> An honest ceiling: this is an n-gram model — it only ever looks at the last
> few words, with no understanding of the whole sentence. So it will always
> sound a little odd no matter how much data you add. Breaking past that is
> exactly what a neural / transformer model does, and seeing this limit is the
> point of the demo.

### Tuning the generation

Open `app.js` and look at the top of `generateResponse()`:

| Constant      | Meaning                                              | Default |
|---------------|------------------------------------------------------|---------|
| `TOP_K`       | How many top candidates the sampler chooses among    | `3`     |
| `MIN_LEN`     | Minimum words before the reply is allowed to end     | `6`     |
| `MAX_LEN`     | Hard cap on reply length                             | `22`    |
| `TEMPERATURE` | Starting value of the slider (0 = greedy … 1.2 = wild) | `0.5` |

`TEMPERATURE` is live-controlled by the slider in the header, so you usually
don't need to edit it. There's also `LOG_DELAY` (ms between log lines) if you
want the right-hand log to stream faster or slower.
