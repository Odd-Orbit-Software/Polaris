# Orbi — seasonal outfit prompts (Polaris Phase 7.2)

Seasonal variants of the four launcher poses. Outputs are **derivatives**: they live in
`launcher/design/raw/seasonal/<theme>/` and never go into Orbi's canonical folder.

| Pose | Used for | Current art (attach as pose reference) | Output |
|---|---|---|---|
| Sitting | Home screen, on the planet | `launcher/design/raw/sitting.jpg` | 1536×2048 portrait |
| Welcome | Splash | `launcher/design/raw/welcome.jpg` | 1536×1536 |
| Sleeping | Screensaver | `launcher/design/raw/sleeping.jpg` | 2048×1152 landscape |
| Tinkering | Settings | `launcher/design/raw/tinkering.jpg` | 1536×2048 portrait |

## How to run (one Gemini chat per theme)

1. **Attach:** `STYLE-GUIDE.md`, `CHARACTER-BIBLE.md`, `CONSISTENCY-CHECKLIST.md`, the canonical HD sheet,
   **plus the current launcher art for the pose** (table above). The pose reference keeps the framing
   identical, so the seasonal art drops into the same spot on screen.
2. **Message 1:** `GEMINI-PROMPT.MD`, unchanged.
3. **Message 2:** the **Seasonal exception** block below, then the theme's **Outfit** block.
4. **Message 3:** the theme's **Sitting** prompt. Check it against the checklist.
5. **Once the sitting image is right, attach it too** and do Welcome, Sleeping and Tinkering in the same
   chat, so the outfit stays identical across all four.
6. Save the results as `raw/seasonal/<theme>/<pose>.png` and I'll key, trim and convert them.

**Rules for all themes:**
- No text anywhere: no "Merry Christmas", no "Happy Birthday", no lettering on eggs, cakes or presents.
  Polaris draws any text itself.
- Snow, confetti, petals, fireworks and shooting stars are **not** drawn in the image. Polaris animates
  them on the sky canvas.
  Things she holds or wears are fine.
- The theme's greens must stay **deep and dark** (St Patrick's especially), never bright lime, so the
  green-screen keying doesn't eat them.

---

## Seasonal exception (Message 2, before every theme)

> This is a seasonal costume variant for a TV launcher. The rules from my first message still apply,
> with one exception: **for this theme only, add the costume pieces I describe below, layered over her
> normal outfit.** Everything not mentioned stays exactly as in the reference: face, hair colour and
> ponytail silhouette, violet eyes, the purple-lensed goggles on top of her head (always visible), the
> headphones around her neck (always visible), hoodie, undershirt, cargo trousers, fingerless gloves
> and boots. The costume is an addition, not a redesign. The props I name are allowed; add no others.
> Match the pose, camera angle and framing of the attached launcher pose image exactly; only the
> costume, props and expression change.

---

## 1. Christmas (1–26 December)

**Outfit:**
> Costume: a classic red Santa hat with white fluffy trim and a white pompom flopping to one side. The
> goggles stay on top of her head, **strapped around the hat**, lenses resting on the white trim. A
> chunky hand-knitted scarf in violet #8B7CF6 and teal #59C3C3 stripes with a small white snowflake
> pattern, loosely wrapped around her neck **below** the headphones so the ear cups stay fully visible.
> A tiny gold bell on the scarf's tassel. Warm, cosy expression; slightly rosy cheeks from the cold.

**Sitting:**
> Sitting pose as in the attached pose image, but instead of waving she holds a steaming mug of hot
> chocolate in both hands, with a marshmallow on top, smiling contentedly over it. Plain mug, violet,
> no pattern or text.

**Welcome:**
> Welcome pose as in the attached pose image: the raised hand still waves, and the other arm holds a
> small wrapped present against her side: violet paper, gold ribbon and bow, no tags or text. Big,
> excited smile.

**Sleeping:**
> Sleeping pose as in the attached pose image. The Santa hat has slipped down over one eye, the pompom
> resting on her knee, and she's snuggled into the scarf. Peaceful, content sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, but instead of the wrench she's untangling a short
> string of fairy lights (small warm bulbs in violet, teal and gold), one bulb held up to inspect, tongue
> slightly out in concentration. Keep the string short and close to her hands.

---

## 2. Halloween (24–31 October)

**Outfit:**
> Costume: a short black-and-violet witch's cape with a high collar and a gold clasp shaped like a
> simple ringed planet, worn over the hoodie. A small tilted witch's hat (dark violet, gold band) pinned
> to the side of her head **beside** the ponytail, so the goggles stay on top of her head and in full
> view. Two little bat-wing hair clips in her bangs. A mischievous, playful grin. Optional small detail:
> painted whisker lines on her cheeks.

**Sitting:**
> Sitting pose as in the attached pose image, waving as before, with a small carved jack-o'-lantern
> sitting on her lap held by the other hand. Simple friendly carved face, warm inner glow, no text.

**Welcome:**
> Welcome pose as in the attached pose image, but the wave is a "boo!" gesture: both hands raised
> playfully like claws, fingerless gloves intact with the correct number of fingers, cape flaring
> slightly behind her. Cheeky open-mouthed grin.

**Sleeping:**
> Sleeping pose as in the attached pose image, wrapped in the cape like a blanket, witch's hat
> squashed and askew, a tiny jack-o'-lantern beside her with its glow dimmed. Peaceful sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, but instead of the wrench she's carving a small
> pumpkin with a little carving tool, a curious, focused expression. Pumpkin on the ground in front of
> her knee. No mess or gore.

---

## 3. St Patrick's Day (14–17 March)

**Green warning (paste with the outfit):**
> All greens in her costume must be **deep emerald or dark forest green** (around #1E6B45), noticeably
> darker and bluer than the background. No lime, neon or bright greens anywhere on her.

**Outfit:**
> Costume: a soft knitted emerald beanie-style bobble hat worn **behind** the goggles, so the goggles
> still sit on top of her head; a small three-leaf shamrock pin (not four-leaf) on the hoodie collar;
> and a thin knitted scarf in emerald and gold. Her undershirt and hoodie stay unchanged. Cheerful,
> warm smile. No leprechaun costume, no pots of gold, no beards, no stereotypes; tasteful and modern.

**Sitting:**
> Sitting pose as in the attached pose image, waving as before, holding a single small shamrock sprig
> in the other hand.

**Welcome:**
> Welcome pose as in the attached pose image, waving, with a small shamrock tucked behind one ear,
> beaming.

**Sleeping:**
> Sleeping pose as in the attached pose image, bobble hat slipped down over her eyes, a shamrock sprig
> resting on her knee.

**Tinkering:**
> Tinkering pose as in the attached pose image with the wrench, but there's a tiny shamrock tied to the
> wrench handle with a gold ribbon. Same focused expression.

**If keying still eats her greens:** regenerate that theme on a flat pure magenta #FF00FF background
instead and tell me; I'll key on magenta.

---

## 4. Birthday (the day, from Settings → Birthdays)

**Outfit:**
> Costume: a small striped party cone hat (violet, teal and gold stripes, gold pompom on top) worn at
> a jaunty angle **beside** the goggles, held on with a thin elastic under the chin; a gold party
> streamer draped around her shoulders. Bright, delighted expression.

**Sitting:**
> Sitting pose as in the attached pose image, waving as before, with three balloons (violet, teal,
> gold) on strings tied to her other wrist, floating up beside her within the frame. Plain balloons, no
> text or patterns.

**Welcome:**
> Welcome pose as in the attached pose image: the raised hand still waves, and the other holds a
> cupcake with violet icing and one lit candle toward the viewer. Big, joyful smile. No text.

**Sleeping:**
> Sleeping pose as in the attached pose image, party hat askew, streamer tangled around her, a party
> blower resting at the corner of her mouth. Happy, worn-out sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, but instead of the wrench she's tying a ribbon around a
> small gift box (violet paper, gold ribbon), tongue slightly out in concentration.

---

## 5. Easter (Good Friday – Easter Monday, date computed each year)

**Outfit:**
> Costume: a soft bunny-ear headband (lavender fur outside, pale pink inside), the ears standing up
> **behind** the goggles so the goggles stay in place on top of her head; one ear slightly floppy. A
> few small pastel spring flowers tucked into the base of her ponytail. Sweet, cheerful expression.

**Sitting:**
> Sitting pose as in the attached pose image, waving as before, with a small woven basket on her lap
> holding three painted eggs (violet, teal and gold with simple stripes and dots, no letters).

**Welcome:**
> Welcome pose as in the attached pose image, waving, holding up one painted egg in the other hand
> to show it off. Proud grin.

**Sleeping:**
> Sleeping pose as in the attached pose image, bunny ears drooping, with a tiny fluffy yellow chick
> asleep on her shoulder.

**Tinkering:**
> Tinkering pose as in the attached pose image, but instead of the wrench she's carefully painting an
> egg with a tiny brush, holding the egg up to inspect it, tongue slightly out.

---

## 6. New Year's Eve (31 December – 1 January)

**Outfit:**
> Costume: a small glossy black mini top hat with a gold band, clipped at a jaunty angle **beside** the
> goggles so the goggles stay on top of her head; a gold sequinned bow pinned to the hoodie collar,
> clear of the headphones. Excited, sparkly-eyed expression.

**Sitting:**
> Sitting pose as in the attached pose image, waving as before, holding a lit sparkler in the other
> hand, held away from her face. Sparks stay tight around the tip of the sparkler; no sparks floating
> around the frame.

**Welcome:**
> Welcome pose as in the attached pose image: the raised hand still waves, and the other hand holds a
> party popper that has just popped, a short burst of gold and violet streamers still attached to it.
> Big cheering grin.

**Sleeping:**
> Sleeping pose as in the attached pose image, the mini top hat tipped forward over her eyes, a burnt-out
> sparkler (unlit, no sparks) still loosely in her hand. Happy, worn-out sleeping face, having stayed up
> past midnight.

**Tinkering:**
> Tinkering pose as in the attached pose image, using the wrench to adjust a small round brass alarm
> clock: plain face with **no numerals or text**, both hands almost at the top (just before midnight).
> Focused expression, tongue slightly out.

---

## 7. Meteor shower nights (Perseids, 11–13 August)

The Geminids (13–14 December) fall inside Christmas, so on those nights Polaris keeps the Christmas
outfit and just adds shooting stars to the sky; no separate art needed.

**Outfit:**
> Costume: a soft stargazing blanket worn like a cape around her shoulders, deep navy with a scattering
> of tiny gold stars, fastened at the front **below** the headphones so the ear cups stay fully visible;
> a small red-light head torch on a thin strap worn **around the goggles**, switched off. Wonder-struck,
> dreamy expression.

**Sitting:**
> Sitting pose as in the attached pose image, but instead of waving she points up and out of frame
> toward the sky with one hand, mouth open in a delighted "ooh", a small brass hand telescope resting in
> her lap in the other hand.

**Welcome:**
> Welcome pose as in the attached pose image: the raised hand still waves, and the small brass hand
> telescope is tucked under the other arm. Big excited smile.

**Sleeping:**
> Sleeping pose as in the attached pose image, curled up in the star blanket, the small brass telescope
> lying beside her, head tipped back as if she fell asleep looking up. Peaceful sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, using the wrench to tighten the small tripod of a little
> brass telescope standing beside her knee, one eye squinting at it in concentration.

**Don't draw** shooting stars, a starry sky or a moon behind her; the background stays flat green.
The stars on the blanket are a printed pattern only.

---

## Checking each result

Run `Orbi/CONSISTENCY-CHECKLIST.md`, plus:
- [ ] Goggles visible on top of her head, not hidden by the hat
- [ ] Headphones and ear-cup insignia visible
- [ ] Same pose and framing as the current launcher art
- [ ] Hands: five fingers each, props held believably
- [ ] No text, letters or invented logos (including on props; no numerals on the NYE clock)
- [ ] Background flat #00FF00 with no spill; costume greens dark (St Patrick's)
