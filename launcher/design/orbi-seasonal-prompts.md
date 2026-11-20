# Orbi — seasonal outfit prompts (Polaris Phase 7.2)

Seasonal variants of the four launcher poses. Outputs are **derivatives**: they live in
`launcher/design/raw/seasonal/<theme>/` and never go into Orbi's canonical folder.

| Pose | Used for | Current art (attach as pose reference) | Aspect to ask for |
|---|---|---|---|
| Sitting | Home screen, on the planet | `launcher/design/raw/sitting.jpg` | landscape 16:9 |
| Welcome | Splash | `launcher/design/raw/welcome.jpg` | portrait 3:4 |
| Sleeping | Screensaver | `launcher/design/raw/sleeping.jpg` | landscape 16:9 |
| Tinkering | Settings | `launcher/design/raw/tinkering.jpg` | landscape 16:9 |

## How to run (one Gemini chat per theme)

1. **Attach:** `STYLE-GUIDE.md`, `CHARACTER-BIBLE.md`, `CONSISTENCY-CHECKLIST.md`, the canonical HD sheet,
   **plus the current launcher art for the pose** (table above). The pose reference keeps the framing
   identical, so the seasonal art drops into the same spot on screen.
2. **Message 1:** `GEMINI-PROMPT.MD`, unchanged.
3. **Message 2:** the **Seasonal exception** block, the **Hands rule**, the theme's **Outfit** block,
   then the matching **Hat rule** if the theme has a hat.
4. **Message 3:** the theme's **Sitting** prompt. Check it against the checklist. If an image comes
   back in the wrong shape or cramped, add to that pose's prompt: *"Landscape 16:9 image, her drawn
   small with plenty of green above her head."* (use that pose's aspect from the table).
5. **Once the sitting image is right, attach it too** and do Welcome, Sleeping and Tinkering in the same
   chat, so the outfit stays identical across all four. **Re-attach it with every pose and every
   retry**, and start the prompt with *"Costume identical to the attached approved image."* Retries
   in a long chat drift (colours, patterns, clasps) if the approved image isn't in that message.
6. Save the results as `raw/seasonal/<theme>/<pose>.jpg` (Gemini's download) for step 7.
   Folder names (use the code's ids for new themes): `christmas`, `halloween`, `stpatricks`, `birthday`, `easter`,
   `newyear`, `perseids`. Pose names: `sitting`, `welcome`, `sleeping`, `tinkering`. A theme can ship
   with only some poses; the rest fall back to the everyday Orbi.
   Extra space above or around her is fine: the converter lines each seasonal image up with the
   everyday art by her face and body, so tall ears or hats don't shrink her on screen.
7. **Convert:** `python tools/seasonal_convert.py <launcher dir> <work dir> [raw folder ...]` (in a
   venv with `opencv-python-headless` and `numpy`, plus ImageMagick). It keys out the green (also
   St Patrick's darker backdrop), drops Gemini's ghost leftovers, aligns each image to
   `cutouts/orbi-<pose>.png` by her face and body, and writes `polaris/app/assets/img/seasonal/<id>/<pose>.webp`
   and `polaris/app/js/seasonal-art.js` (how far a hat or prop reaches past the everyday image).
   Raw folder `meteor` becomes `perseids` and `newyears` becomes `newyear`. Check the PNGs in the
   work dir on a dark background before committing.

**Rules for all themes:**
- No text anywhere: no "Merry Christmas", no "Happy Birthday", no lettering on eggs, cakes or presents.
  Polaris draws any text itself.
- Snow, confetti, petals, fireworks and shooting stars are **not** drawn in the image. Polaris animates
  them on the sky canvas.
  Things she holds or wears are fine.
- The theme's greens must stay **deep and dark** (St Patrick's especially), never bright lime, so the
  green-screen keying doesn't eat them.
- **Any theme with a hat** (Christmas, Halloween, St Patrick's, Birthday, New Year's Eve): paste the
  matching **Hat rule** below straight after the Outfit block.

---

## Hands rule (paste in Message 2, after the Seasonal exception, for every theme)

Gemini adds a third hand when a prop is new: it keeps both of the reference's hands and adds one for the prop.
Every pose prompt below therefore says what **each** of her two hands does. "Raised hand" and "lower hand"
mean the hands as they are in the attached pose image (viewer's left / viewer's right):

| Pose | Raised hand (viewer's left) | Lower hand (viewer's right) |
|---|---|---|
| Sitting | waving | flat on the ground behind her, propping her up |
| Welcome | waving | hanging relaxed at her side |
| Tinkering | holding the wrench | resting on her knee |
| Sleeping | both hands tucked together under her cheek | |

> **Hands:** Orbi has two arms and two hands, both in fingerless gloves with five fingers each. In each
> image I'll say what her raised hand and her lower hand are doing, using the attached pose image's
> hands. A prop is always held by one of those two hands. When a hand takes a prop, that same arm moves
> to hold it: its old action (waving, propping, resting) stops. Both arms come from her shoulders,
> inside the hoodie sleeves.

Gemini keeps every hand that's in the pose image. So a prop goes **exactly where an existing hand
already is**, and the prompt says that hand now holds it *instead of* what it did. When a hand has to
move, the prompt says what is now in the place it left ("her side is clear: just hoodie and trousers").

What draws cleanly, best first: (1) a hand **left exactly as in the pose image**, with the prop placed
next to it; (2) a **wrap** grip on a handle, the way she holds the wrench; (3) a flat hand or a pinch.
What goes wrong: asking a hand to stay where it is *and* change shape, especially turning a palm-down
hand palm-up to hold something (Gemini blends the two into a mangled hand).

Every hand action below uses one of three simple grips, named in the prompt, because Gemini draws these
cleanly and mangles in-between ones ("steadying", "tying", "untangling"):
- **flat:** palm down, four fingers together and straight, thumb alongside;
- **pinch:** thumb and index finger pinching, the other three fingers curled into the palm;
- **wrap:** all four fingers wrapped round a handle, thumb over them, like holding the wrench.

**Correction (a hand's fingers come out wrong):** redraw just that hand, naming its grip:
> Edit only her [lower / raised] hand. It lies **flat** on [the box lid]: palm down, four fingers
> together and straight, thumb along the side, the fingerless glove covering the hand up to the first
> knuckle of each finger. Five fingers. Keep everything else identical.

(Swap in the grip from the prompt: flat, pinch or wrap.)

**Correction (something is cut off at the image edge):**
> Zoom out: make her smaller in the image, centred, keeping the same [landscape 16:9] image, with a band of
> flat #00FF00 green about a fifth of the image height above the tips of her [bunny ears]. Complete the
> [ear] that was cut off, matching the other one. Keep her pose, face, hands, props and everything else
> identical.

**Correction (part of her normal outfit disappears, e.g. the hoodie):**
> Edit only her clothes: she's missing her dark violet hoodie. Put it back, open at the front, sleeves
> to her wrists with the fingerless gloves over the cuffs, planet patch on the sleeve, over the lavender
> undershirt with its planet logo. [Accessory, e.g. "The gold bow sits at the top of the hoodie's zip."]
> Keep her pose, face, hands, props and everything else identical.

**Correction (an extra hand appears).** "Remove the extra hand" rarely works. Two things that do:
1. **Mark it.** Scribble over the extra hand (and its forearm) in red in any image editor, upload that
   copy, and send:
   > Replace the area marked in red with what would be behind it: [her dark cargo trousers and thigh
   > pocket]. Remove the red marks. Keep everything else identical.
2. **Without marking**, describe what fills that space, not what to delete:
   > Edit only [her thigh below the gift box]: there it shows only her dark cargo trousers and the thigh
   > pocket, smooth fabric. Her two hands are the one pinching the ribbon and the one on the box.
   > Keep everything else identical.

If neither works, regenerate with the prompt; the corrected prompts now put each prop where a hand
already is, which is what stops the third hand in the first place.

---

## Headphones and neck accessories

If a theme puts anything around or at her neck (scarf, cape collar, bow, streamer, blanket), **she
takes her headphones off for that theme**; otherwise Gemini draws the accessory through them. Only
Easter keeps the headphones. Each outfit below says which.

---

## Hat rule (paste after the Outfit block for any theme with a hat)

Orbi's ponytail is normally tied **high on her crown**, right where a full hat sits. Asked to keep
both, Gemini keeps the ponytail and pushes it out through the hat. So for full hats the rule
**re-ties the ponytail low at the nape**. It's described positively throughout: naming "hair through
the hat", even as a "don't", tends to put it in the picture.

**Full hat (Christmas, St Patrick's):**
> **Hairstyle for this theme:** because the hat covers the crown of her head, where her ponytail is
> normally tied, her hair is tied in a **low ponytail at the nape of her neck** instead. The hat sits
> snugly over her whole crown and the back of her head, down to the nape. From the trim/cuff upward
> there is only hat: a smooth, rounded shape over her flattened hair. Her hair appears only **below**
> the trim: the fringe pushed down over her forehead, the sides puffing out over her ears, and the low
> ponytail starting at the nape, just under the back of the trim, hanging down behind her shoulder over
> the hoodie. The ponytail keeps its usual colour, length and wavy ends, tied with her usual tie. Soft
> contact shadow where the trim meets her hair.

**Small hat pinned or clipped on (Halloween, Birthday, New Year's Eve):** her high ponytail stays as it is.
> **Hat placement:** the small hat is pinned to one side of her head, clear of her high ponytail, which
> stays exactly as in the reference. The hat's base sits on top of her hair, pressing a small dip into
> it, with the hair around the base flowing underneath the hat. Soft contact shadow under the hat.

**Correction (when the hair still comes out of the hat).** Send it as an edit on the image, naming the spot:
> Edit only her hair and hat. The purple hair coming out of the side of the hat, between the white
> trim and the pompom, should not be there: that part of the hat is solid red. Re-tie her ponytail
> low at the nape of her neck, starting just below the back of the white trim and hanging behind her
> shoulder. Keep her face, the goggles, the scarf, the pose and everything else identical.

(Change "between the white trim and the pompom" to wherever the hair appears.)

---

## Seasonal exception (Message 2, before every theme)

> This is a seasonal costume variant for a TV launcher. The rules from my first message still apply,
> with one exception: **for this theme only, add the costume pieces I describe below, layered over her
> normal outfit.** Everything not mentioned stays exactly as in the reference: face, hair colour and
> ponytail (with a full hat it's re-tied low at the nape; see the hat rule), violet eyes, the
> purple-lensed goggles on top of her head (always visible), the headphones around her neck (unless
> the outfit says she's taken them off), hoodie, undershirt, cargo trousers, fingerless gloves and
> boots. The costume is an addition, not a redesign. The props I name are allowed; add no others.
> Match the pose and camera angle of the attached launcher pose image, and use **the same aspect ratio
> as that pose image** (Sitting, Tinkering and Sleeping: landscape 16:9; Welcome: portrait 3:4).
> **Draw her smaller in the frame than in the pose image**, centred, so there is a band of empty flat
> green **about a fifth of the image height above the highest tip of her headwear** (ears, hat,
> pompom) and clear green beside anything she holds. Her exact size doesn't matter; leaving that space
> does. Nothing she wears or holds touches the edge of the image, except where the pose image itself
> cuts her off (her legs in Welcome). Only the costume, props and expression change.

---

## 1. Christmas (1–26 December)

**Outfit** (+ full-hat rule):
> Costume: a classic red Santa hat with white fluffy trim and a white pompom flopping to one side, pulled
> down snugly over her whole crown: the white trim sits low across her forehead, above her ears and
> round the back at the nape, her fringe pushed down under it and her hair puffing out beneath the
> trim at the sides. The tail of the hat flops to one side, resting on her shoulder, and the hat is
> smooth red all the way down to the trim. The goggles are **strapped around the outside of the hat**,
> the strap pressing a slight dent into the red fabric, lenses resting on the white trim at the front.
> A chunky hand-knitted scarf in violet #8B7CF6 and teal #59C3C3 stripes with a small white snowflake
> pattern, wrapped snugly around her neck, a tiny gold bell on its tassel. **For this theme she has
> taken her headphones off**: the scarf is the only thing around her neck. Warm, cosy expression;
> slightly rosy cheeks from the cold.

**Sitting:**
> Sitting pose as in the attached pose image, but both arms are now in front of her. **Hands:** both
> hands wrap round one steaming mug of hot chocolate (marshmallow on top) held in front of her chest.
> Behind her, where a hand props her up in the pose image, there's only the ground. Plain violet mug,
> no pattern or text. Smiling contentedly over it.

**Welcome:**
> Welcome pose as in the attached pose image. **Hands:** her raised hand waves exactly as in the pose
> image. Her lower hand, hanging at her side where it is in the pose image, holds a small wrapped
> present by its ribbon in a **wrap** grip, the present dangling against her hip: violet paper, gold
> ribbon and bow, no tags or text. Big, excited smile.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek as in the
> pose image, holding nothing. The Santa hat has slipped down over one eye, the pompom resting on the
> ground, and she's snuggled into the scarf. Her hair spills out below the trim and her low ponytail
> rests on her shoulder. Peaceful, content sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, no wrench in this image. **Hands:** her raised hand, at
> the wrench's height, holds up one bulb of a string of fairy lights in a **pinch** (thumb and index
> finger, other fingers curled in) to inspect it. The rest of the short string hangs down from it in a
> loose loop and lies coiled on her knee, under her lower hand, which lies **flat** on her knee as in
> the pose image. Small warm bulbs in violet, teal and gold. Tongue slightly out in concentration.

---

## 2. Halloween (24–31 October)

**Outfit** (+ small-hat rule):
> Costume: a short black-and-violet witch's cape with a high collar and a gold clasp shaped like a simple
> ringed planet, worn over the hoodie. **For this theme she has taken her headphones off**: the cape's
> collar stands up around her neck. A small tilted witch's hat (dark violet, gold band) pinned to the
> side of her head beside the ponytail, so the goggles stay on top of her head and in full view; its
> brim rests on her hair, the hair dipping under it. Two little bat-wing hair clips in her fringe. A
> mischievous, playful grin. Optional: painted whisker lines on her cheeks.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand waves as in the pose image. Her
> lower hand stays down beside her hip, but instead of the ground it rests on top of a small carved
> jack-o'-lantern sitting there. Simple friendly carved face, warm inner glow, no text.

**Welcome:**
> Welcome pose as in the attached pose image, but both arms are raised for a "boo!". **Hands:** her
> raised hand curls into a playful claw at the same height as the wave; her other arm is lifted to
> make the same claw at shoulder height. Her sides are clear: just hoodie and cape, with no hand
> hanging there. Two clawed hands, nothing in them. Cape flaring slightly behind her. Cheeky
> open-mouthed grin.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. The cape is wrapped over her like a blanket, the witch's hat squashed and askew, still sitting
> on her hair. A tiny jack-o'-lantern sits on the ground in front of her knees, its glow dimmed.
> Peaceful sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, no wrench in this image. **Hands:** her raised hand
> holds a small pumpkin-carving tool in a **wrap** grip, where the wrench is in the pose image. A
> small pumpkin sits on her thigh **exactly where her lower hand rests in the pose image**, and that
> same hand now lies **flat** on top of the pumpkin instead of on her thigh. Curious, focused
> expression. No mess or gore.

---

## 3. St Patrick's Day (14–17 March)

**Green warning (paste with the outfit):**
> All greens in her costume must be **deep emerald or dark forest green** (around #1E6B45), noticeably
> darker and bluer than the background. No lime, neon or bright greens anywhere on her.

**Outfit** (+ full-hat rule):
> Costume: a soft knitted emerald bobble beanie pulled snugly onto her head, its folded cuff low across
> her forehead, over the tops of her ears and round the back at the nape. It flattens her hair on top;
> her fringe is pushed down from under the cuff and her hair flares out beneath it at the sides. The
> goggles rest **on the beanie's cuff**, strap around the outside of the knit. A small three-leaf
> shamrock pin (not four-leaf) on the hoodie, and a thin knitted scarf in emerald and gold. **For this
> theme she has taken her headphones off**: the scarf is the only thing around her neck. Cheerful, warm
> smile. Tasteful and modern: no leprechaun costume, pots of gold or beards.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand waves as in the pose image, with
> a single small shamrock sprig held between thumb and finger as she waves. Her lower hand stays flat
> on the ground behind her, as in the pose image.

**Welcome:**
> Welcome pose as in the attached pose image. **Hands:** exactly as in the pose image: raised hand waving,
> lower hand relaxed at her side, both empty. A small shamrock is tucked behind one ear. Beaming.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. The bobble hat has slipped down over her eyes, her hair squashed out from under the cuff, and
> a shamrock sprig lies on the ground beside her.

**Tinkering:**
> Tinkering pose as in the attached pose image. **Hands:** exactly as in the pose image: raised hand
> holding the wrench, lower hand on her knee. A tiny shamrock is tied to the wrench handle with a gold
> ribbon. Same focused expression.

**If keying still eats her greens:** regenerate that theme on a flat pure magenta #FF00FF background
instead and tell me; I'll key on magenta.

---

## 4. Birthday (the day, from Settings → Seasons & birthdays)

**Outfit** (+ small-hat rule):
> Costume: a small striped party cone hat (violet, teal and gold stripes, gold pompom on top) worn at a
> jaunty angle beside the goggles, held on with a thin elastic under the chin; the cone's base sits on
> her hair, pressing a small dip into it. A gold party streamer draped around her shoulders, over her usual hoodie. **For this
> theme she has taken her headphones off**: the streamer is the only thing around her neck and
> shoulders. Bright, delighted expression.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand waves as in the pose image, with
> the strings of three balloons (violet, teal, gold) tied around that wrist, the balloons floating just
> above it within the frame. Her lower hand stays flat on the ground behind her. Plain balloons, no
> text or patterns.

**Welcome:**
> Welcome pose as in the attached pose image, but her lower arm is bent up in front of her. **Hands:**
> her raised hand waves exactly as in the pose image. Her lower hand holds a cupcake with violet icing
> and one lit candle out toward the viewer at waist height, in an open palm. Her side, where that hand
> hangs in the pose image, is clear: just hoodie and trousers. Big, joyful smile. No text.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. The party hat is askew, still resting on her hair, the streamer tangled around her, and a
> party blower rests at the corner of her mouth. Happy, worn-out sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image, no wrench in this image. A small gift box (violet
> paper, gold ribbon already tied round it in a cross) sits on her thigh **exactly where her lower
> hand rests in the pose image**, and that same hand now lies **flat** on the box's lid (palm down,
> four fingers together and straight, thumb along the side) instead of on her thigh. **Hands:** that
> flat hand on the box, and her raised hand, at the wrench's height, holding one loose end of the
> ribbon in a **pinch** (thumb and index finger, other fingers curled in), pulling it up from the box
> in a short, straight line. Both hands are accounted for: one on the box, one pinching the ribbon.
> Tongue slightly out in concentration.

---

## 5. Easter (Good Friday – Easter Monday, date computed each year)

**Outfit:**
> Costume: a soft bunny-ear headband (lavender fur outside, pale pink inside), short rounded ears
> about the height of her face, standing up
> **behind** the goggles so the goggles stay in place on top of her head; one ear slightly floppy. The
> headband sits on her hair and tucks into it slightly, the ears standing in front of the hair behind
> them. A few small pastel spring flowers tucked into the base of her ponytail. Headphones around her
> neck as usual. Sweet, cheerful expression.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand waves as in the pose image. Her
> lower hand stays down beside her hip, but instead of the ground it rests on the handle of a small
> woven basket sitting there, holding three painted eggs (violet, teal and gold with simple stripes and
> dots, no letters).

**Welcome:**
> Welcome pose as in the attached pose image, but her lower arm is bent up in front of her. **Hands:**
> her raised hand waves exactly as in the pose image. Her lower hand holds one painted egg in an open
> palm in front of her chest, showing it off. Her side, where that hand hangs in the pose image, is
> clear: just hoodie and trousers. Proud grin.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. Her bunny ears droop, and a tiny fluffy yellow chick is asleep on her shoulder.

**Tinkering:**
> Tinkering pose as in the attached pose image, no wrench in this image. **Hands:** her raised hand
> holds a tiny paintbrush in a **wrap** grip, exactly the way it holds the wrench in the pose image,
> the bristles freshly dipped in violet paint, and she eyes the tip. Her lower hand is **unchanged
> from the pose image**: same place on her knee, same shape, holding nothing. A painted egg (violet,
> teal and gold, simple stripes and dots, no letters) stands in a small plain egg cup on the ground in
> front of her knee, within easy reach. Tongue slightly out.

---

## 6. New Year's Eve (31 December – 1 January)

**Outfit** (+ small-hat rule):
> Costume: a small glossy black mini top hat with a gold band, clipped at a jaunty angle beside the
> goggles so the goggles stay on top of her head; its brim sits on her hair, the hair dipping under it.
> She wears her **usual dark violet hoodie, open at the front, sleeves to her wrists, planet patch on
> the sleeve**, over her usual lavender undershirt with the planet logo. A small gold sequinned bow is
> pinned at the top of the hoodie's zip, where the two sides of the collar meet below her chin. **For
> this theme she has taken her headphones off**: the bow is the only thing at her neck. Excited,
> sparkly-eyed expression.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand, instead of waving, holds a lit
> sparkler up and away from her face at the same height. Her lower hand stays flat on the ground behind
> her, as in the pose image. Sparks stay tight around the sparkler's tip, none floating around the frame.

**Welcome:**
> Welcome pose as in the attached pose image, but her lower arm is bent up in front of her. **Hands:**
> her raised hand waves exactly as in the pose image. Her lower hand holds a party popper that has
> just popped in a **wrap** grip at chest height, aimed upward, a short burst of gold and violet
> streamers still attached to it. Her side, where that hand hangs in the pose image, is clear: just
> hoodie and trousers. Big cheering grin.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. The mini top hat is tipped forward over her eyes, and a burnt-out sparkler (unlit, no sparks)
> lies on the ground near her hands. Happy, worn-out sleeping face, having stayed up past midnight.

**Tinkering:**
> Tinkering pose as in the attached pose image. **Hands:** her raised hand holds a small round brass
> alarm clock up at the height where the wrench is in the pose image, the clock face turned toward the
> viewer, and she peers at it closely. Her lower hand rests on her knee as in the pose image, loosely
> holding the wrench, its head resting on her thigh. Plain cream clock face with **no numerals, tick
> marks or text**, both clock hands almost at the top (just before midnight). Focused, tongue slightly
> out.

---

## 7. Meteor shower nights (Perseids, 11–13 August)

The Geminids (13–14 December) fall inside Christmas, so on those nights Polaris keeps the Christmas
outfit and just adds shooting stars to the sky; no separate art needed.

**Outfit:**
> Costume: a soft stargazing blanket worn like a cape over her usual hoodie, deep navy with a scattering
> of tiny gold stars, fastened at the front of her neck. **For this theme she has taken her headphones
> off**: the blanket's fastening is the only thing at her neck. A small red-light head torch on a thin
> strap worn around the goggles, switched off. Wonder-struck, dreamy expression.

**Sitting:**
> Sitting pose as in the attached pose image. **Hands:** her raised hand, instead of waving, points up
> and out of frame toward the sky. Her lower hand stays flat on the ground behind her. A small brass
> hand telescope lies across her lap, resting there, not held. Mouth open in a delighted "ooh".

**Welcome:**
> Welcome pose as in the attached pose image. **Hands:** her raised hand waves as in the pose image. Her
> lower arm, still at her side, holds the small brass hand telescope tucked against her hip. Big
> excited smile.

**Sleeping:**
> Sleeping pose as in the attached pose image. **Hands:** both hands stay tucked under her cheek, holding
> nothing. She's curled up in the star blanket, the small brass telescope lying on the ground beside
> her. Peaceful sleeping face.

**Tinkering:**
> Tinkering pose as in the attached pose image. **Costume identical to the attached approved Perseids
> image:** the same deep navy blanket-cape with tiny gold stars, the same clasp, no hood; the same
> head torch. **Hands:** both hands are **unchanged from the pose image**: her raised hand holds the
> wrench up exactly as in the pose image, and her lower hand rests on her knee, holding nothing. A
> small brass telescope on a thin three-legged tripod stands on the ground **beside her, on the side
> of her raised hand, with clear green between it and her body**; no part of it overlaps her legs or
> boots. Its tube points diagonally up toward the sky, away from her. She looks along it with one eye
> closed, as if lining it up, wrench ready to adjust it.

**Don't draw** shooting stars, a starry sky or a moon behind her; the background stays flat green.
The stars on the blanket are a printed pattern only.

---

## Checking each result

Run `Orbi/CONSISTENCY-CHECKLIST.md`, plus:
- [ ] Goggles visible on top of her head, not hidden by the hat
- [ ] Hats: only hat above the trim, hair compressed under it; full hats have the low ponytail at the nape
- [ ] Headphones: off in every theme except Easter, with no ghost of them under the scarf/collar/bow
- [ ] Exactly two hands, each doing what the prompt says; no third hand holding the prop
- [ ] Her normal outfit is all there: hoodie (open, planet patch), undershirt with planet logo, cargo
  trousers, gloves, boots; nothing traded for the costume
- [ ] Same pose and size as the current launcher art; nothing she wears or holds touches the image
  edge (ears, hat tips, balloons, sparkler)
- [ ] Five fingers each, props held believably
- [ ] No text, letters or invented logos (including on props; no numerals on the NYE clock)
- [ ] Background flat #00FF00 with no spill; costume greens dark (St Patrick's)
