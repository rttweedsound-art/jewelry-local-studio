# Jewelry Local Studio

**100% Local PC Desktop Jewelry Photography Studio** — **Zero API Keys · Zero Cloud · Free Unlimited Renders**

แอปพลิเคชันแต่งและถ่ายภาพเครื่องประดับสำหรับใช้งานส่วนตัวบนคอมพิวเตอร์ของคุณเอง (Windows / macOS / Linux) ไม่ต้องใช้ API Key ไม่ต้องจ่ายค่าเครดิต ไม่ส่งรูปสินค้าออกนอกเครื่อง และจัดเก็บภาพทั้งหมดลงดิสก์ของคุณโดยตรง

---

## จุดเด่น (Highlights)

- **100% Local & Private:** ทำงานในเครื่องทั้งหมดผ่าน Electron + Node Local Bridge เก็บคลังภาพจริงไว้ที่ `~/JewelryLocalStudio/gallery/`
- **2 โหมดสร้างภาพในเครื่อง:**
  - **Instant Offline Pro** (ทำงานได้ทุกเครื่องแม้ไม่มีการ์ดจอ): Smart Cutout + Magic Eraser + **3D Perspective Tilt / Skew** + **Manual Occlusion Brush** (แปรงระบายซ่อนก้านแหวนหลังนิ้ว) + แสง/เงาสะท้อน + ลายน้ำชื่อร้าน
  - **Local AI 3D (ComfyUI GPU)**: ต่อตรงกับการ์ดจอ NVIDIA หรือ Apple Silicon Mac ผ่าน ComfyUI ในเครื่อง (`http://127.0.0.1:8188`) รองรับ **FLUX.2 Klein 4B**, **Qwen-Image-Edit 2509** และไฟล์ **Custom Workflow JSON**
- **ชุดภาพสินค้า eBay / Etsy (5 ภาพในคลิกเดียว):** สร้างครบเซต **ภาพสินค้าปกติ 3 มุม** (พื้นขาวหน้าปก, มุมเฉียง 3/4 หินอ่อน, โคลสอัปหรู/แท่นโชว์) + **ภาพสวมใส่บนตัวแบบจริง 2 มุม** (Close-Up + Lifestyle Pose 2 ทั้งหญิงและชาย) รองรับส่งออกยกโฟลเดอร์ PNG / JPG และจัดเข้าคอลเลกชันอัตโนมัติ
- **คลังภาพและคอลเลกชันบนดิสก์จริง:** แยกโฟลเดอร์, คัดรายการโปรด, เลือกลบ/ย้ายหลายภาพ, เปรียบเทียบ Before/After และส่งออกไฟล์ PNG / JPG

---

## วิธีเปิดใช้งานบน PC ใน 3 ขั้นตอน

### 1. ติดตั้ง Node.js (ครั้งเดียว)
ดาวน์โหลดและติดตั้ง **Node.js 20 LTS** หรือใหม่กว่า จาก [https://nodejs.org](https://nodejs.org)

### 2. เปิดแอปแบบคลิกเดียว
- **Windows:** ดับเบิลคลิก **`Start-Windows.bat`**
- **macOS / Linux:** ดับเบิลคลิก **`Start-Mac-Linux.command`** (หรือรัน `./Start-Mac-Linux.command`)

> เปิดครั้งแรกสคริปต์จะติดตั้งแพ็กเกจ (รวมถึง Electron) ให้อัตโนมัติ จากนั้นเปิดหน้าต่างโปรแกรม **Jewelry Local Studio** ทันที

### 3. เปิดใช้โหมด Local AI 3D ด้วยการ์ดจอ (ไม่บังคับ)
1. ติดตั้ง [ComfyUI](https://github.com/comfyanonymous/ComfyUI) บนคอมพิวเตอร์ของคุณ
2. เปิดหน้า **Local AI (GPU)** ในแอป → เลือกโฟลเดอร์ ComfyUI → กด **ดาวน์โหลดแพ็กนี้** (`FLUX.2 Klein 4B` แนะนำสำหรับ VRAM 8–12 GB / `Qwen-Image-Edit 2509` สำหรับ VRAM 12–16 GB+) หรือใช้คำสั่ง:
   ```bash
   npm run download-models -- flux2-klein-4b /path/to/ComfyUI
   ```
3. กด **เริ่ม ComfyUI** → **ทดสอบเชื่อมต่อ** → **สแกนโมเดลในเครื่อง** จากนั้นกลับไปที่หน้า **สตูดิโอถ่ายภาพ** แล้วเลือก **Local AI 3D (ComfyUI)** ได้ทันที!

---

## Quick Start (English)

1. Install **Node.js 20 LTS+** from [https://nodejs.org](https://nodejs.org).
2. Launch **`Start-Windows.bat`** (Windows) or **`Start-Mac-Linux.command`** (macOS/Linux).
3. Use **Instant Offline Pro** immediately on any PC, or open **Local AI (GPU)** to connect/launch local ComfyUI (`http://127.0.0.1:8188`) for true 3D GPU synthesis with Apache 2.0 open-weight models (`FLUX.2 Klein 4B` or `Qwen-Image-Edit 2509`).

### Build Native Installer (Optional)
```bash
npm run build:win   # Windows NSIS installer + portable .exe
npm run build:mac   # macOS .dmg
```

All generated photos, thumbnails, collections, and settings are stored locally inside `~/JewelryLocalStudio/`.

---

## Bundled Gemini / Antigravity Skill (`jewelry-photo-studio`)

ในโปรเจกต์นี้มี Skill สำเร็จรูปสำหรับสั่ง Gemini / Antigravity สร้างภาพเครื่องประดับและชุดภาพ eBay/Etsy (3 สินค้า + 2 สวมใส่บนนางแบบ/นายแบบ) อยู่ที่:

- [`.agents/skills/jewelry-photo-studio/SKILL.md`](.agents/skills/jewelry-photo-studio/SKILL.md) — ขั้นตอนหลัก (Identity Lock → 4 โหมด → QA Checklist)
- [`references/prompt-recipes.md`](.agents/skills/jewelry-photo-studio/references/prompt-recipes.md) — เทมเพลต Prompt แยกตามประเภท (`ring` / `earring` / `necklace` / `bracelet`)
- [`references/quality-checklist.md`](.agents/skills/jewelry-photo-studio/references/quality-checklist.md) — เกณฑ์ตรวจภาพ 6 ข้อและคำสั่งแก้เมื่อภาพผิดเพี้ยน
- [`references/gemini-gem-instructions.md`](.agents/skills/jewelry-photo-studio/references/gemini-gem-instructions.md) — คำสั่งพร้อมคัดลอกไปวางสร้าง **Gemini Gem** บน [gemini.google.com](https://gemini.google.com)

