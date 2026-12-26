---
name: jewelry-photo-studio
description: >-
  Creates photorealistic haute joaillerie product photography and virtual
  on-model try-on photos from uploaded jewelry photos using generate_image.
  Use whenever the user asks (in English or Thai) to photograph, stage, edit,
  or generate jewelry images (rings, earrings, necklaces, bracelets, pendants,
  แหวน, ต่างหู, สร้อยคอ, กำไล, จิลเวอรี่, เครื่องประดับ), place jewelry on a
  human model (ลองใส่/สวมใส่บนนางแบบหรือนายแบบ), build an eBay/Etsy 5-photo
  listing pack (3 normal studio product images + 2 worn human model photos),
  or create clean white-background, marble, obsidian, or display-stand shots.
---

# Jewelry Photo Studio

Generate commercial, haute joaillerie-grade jewelry photos from a customer's
product photo while strictly preserving every gemstone facet, prong, metal
tone, and physical proportion.

## Supported Modes

Choose the mode that matches the user's request:

- **Mode A — 5-Photo eBay / Etsy Listing Pack (default for listing/full-set requests):**
  3 normal product images + 2 human model worn photos.
- **Mode B — On-Model Try-On Pair:**
  2 human model worn photos (`model_closeup_worn` + `model_lifestyle_worn`).
- **Mode C — Product-Only Trio:**
  3 normal product images (`ebay_white_hero`, `angle_marble_shot`, `luxury_detail_shot`).
- **Mode D — Single Custom Shot:**
  1 targeted studio scene or model pose requested by the user.

## Step-by-Step Procedure

### 1. Inspect the Uploaded Jewelry Photo(s) First
- Call `view_file` on every jewelry image the user provided (and any custom model/backdrop image if supplied).
- Build a strict **Jewelry Identity Lock** note before writing any prompt:
  - Category (`ring`, `earring`, `necklace`, `bracelet`)
  - Metal tone and finish (e.g., high-polish 18k rose gold, satin yellow gold, platinum/white gold)
  - Center and side gemstones (exact cut, color, clarity, setting style)
  - Prong / bezel count, gallery shape, pavé shoulder stones, engraving, chain link type
  - Real-world millimeter proportion (so the piece renders at authentic human scale)
- Only ask the user for clarification if **neither** an image **nor** a piece description was provided.

### 2. Choose Shot Plan & Parameters
- Pick Mode A, B, C, or D based on the request.
- Pick model gender: default to `female` unless the piece is clearly masculine or the user requests `male` or `unisex` (`female` close-up + `male` lifestyle).
- Pick a valid `AspectRatio` for `generate_image`:
  - `'1:1'` (default for eBay / Etsy / catalog)
  - `'3:4'` (vertical portrait / Facebook / lookbook)
  - `'9:16'` (Stories / Reels)
  - `'4:3'`, `'3:2'`, `'16:9'`, or `'2:3'` only if explicitly requested.

### 3. Load Prompt Recipes
Read [references/prompt-recipes.md](./references/prompt-recipes.md) to get the
exact Identity Lock block and category-specific prompt recipes (product hero,
3/4 marble angle, luxury stand/obsidian detail, macro on-model close-up, and
sunlit lifestyle Pose 2).

### 4. Generate Images via `generate_image`
- **Always** pass the user's primary uploaded jewelry image path in `ImagePaths` (add up to 2 extra angle photos or a custom model/backdrop photo; max 3 paths total).
- Use valid lowercase underscore `ImageName` values (max 3 words):
  - `ebay_white_hero` — Shot 1 (pure `#FFFFFF` hero shot)
  - `angle_marble_shot` — Shot 2 (elevated 3/4 marble/travertine angle)
  - `luxury_detail_shot` — Shot 3 (obsidian plinth / porcelain bust / ceramic ear stand)
  - `model_closeup_worn` — Shot 4 (macro on-model worn photo)
  - `model_lifestyle_worn` — Shot 5 (sunlit editorial lifestyle Pose 2)
- Launch parallel `generate_image` calls for multi-shot sets.

### 5. Visual Quality Assurance & Self-Correction
Inspect every generated image against [references/quality-checklist.md](./references/quality-checklist.md):
1. Identity match (same metal, stones, prong count, shape — no hallucinated redesigns)
2. Realistic human scale (never oversized/cartoonish)
3. True 3D occlusion & wrap (rear shank hidden behind finger, hoop passing through earlobe, chain curving behind neck, cuff wrapping wrist)
4. Natural contact shadows & matched skin/environment reflections
5. Clean 5-finger anatomy, **zero extra jewelry** on the model, zero text/watermarks
6. Clean commercial eBay / Etsy polish

If any image fails a check, regenerate **that specific shot once** using the targeted corrective wording from [references/quality-checklist.md](./references/quality-checklist.md).

### 6. Deliver Clean Summary
- Reply concisely in the user's language (Thai or English).
- Label each generated image clearly (e.g., `01 ภาพหน้าปกพื้นขาว`, `02 มุมเฉียง 3/4 หินอ่อน`, `03 โคลสอัปหรู/แท่นโชว์`, `04 สวมใส่บนตัวแบบ (Close-Up)`, `05 สวมใส่บนตัวแบบ (Lifestyle)`).
- Offer quick next options: swap model gender (`female` / `male` / `unisex`), regenerate a single shot, change aspect ratio, or switch backdrop style.

## Gemini Web (Gems) Compatibility
For users who want to paste these same instructions into a personal **Gemini Gem** on the web (`gemini.google.com`), direct them to [references/gemini-gem-instructions.md](./references/gemini-gem-instructions.md).
