# Typing Speed Test

Copy short sentences for 30 or 60 seconds. The first key starts the clock, and every finished sentence adds a wagon to the train. 12 languages, each with its own sentences, plus English for everyone.

- `js/texts.js` holds the sentences, `js/app.js` the rules. Speed is keystrokes a minute for Korean, characters a minute for Chinese, Japanese and Russian, and words of five characters for the rest.
- The typed text is lined up with the sentence by edit distance, so one missing letter costs one miss. Syllables and readings the keyboard has not closed yet are not judged.
- Best results stay in this browser (`typing_v2`).

## Measurement

`typing_test_view` → `typing_test_start` (first key) → `typing_test_complete` (time is up), then `typing_test_share` and `typing_related_click`, each once per page load. No speed, accuracy or typed text is sent.

## Advertising

Ad serving is suspended for the invalid-traffic restriction that began on 2026-09-11. No ad code of any kind is on the page.

## Verification

Run `npm run verify:apps -- typing-speed --all-langs` and `node scripts/verify-restricted-ad-projects.js` from the portfolio root.
