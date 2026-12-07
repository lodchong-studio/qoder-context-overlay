# Qoder Context Overlay v1.0.0

Overlay ขนาดเล็กสำหรับ **Qoder Desktop** (Windows x64) — แค่เอาเมาส์ไปชี้ที่ badge เพื่อดู **Context Window**, สัดส่วน token แยก 10 หมวด, credits และอัตราการใช้งานของแชทที่กำลังเปิดอยู่ โดยไม่ต้องสลับหน้าต่าง

A lightweight companion overlay for **Qoder Desktop** (Windows x64). Hover the badge to inspect the active chat's **Context Window**, 10-category token breakdown, credits, and usage stats without switching windows.

![Qoder Context Overlay Preview](assets/preview.png)

---

## ดาวน์โหลด / Download

- **Latest Release (Windows x64 Portable ZIP):** [QoderContextOverlay-v1.0.0-win64.zip](https://github.com/lodchong-studio/qoder-context-overlay/releases/download/v1.0.0/QoderContextOverlay-v1.0.0-win64.zip) (~152 MB)
- **All Releases:** [GitHub Releases](https://github.com/lodchong-studio/qoder-context-overlay/releases)
- **SHA-256:** `B2CED866846EBEEEF77089BF114EACA3382317F4BB0B71BA3DF1503A6D5D045F`

---

## ความสามารถหลัก / Features

- **เกาะติดหน้าต่าง Qoder (Owned Window):** แสดงซ้อนเฉพาะกับหน้าต่าง Qoder ไม่ลอยทับโปรแกรมอื่น และย่อ/ปิดตาม Qoder อัตโนมัติ
  - *Attaches as an owned window to Qoder Desktop — stays bound to Qoder, never floats over other apps, and minimizes/closes with Qoder.*
- **เจาะลึก Context Window 10 หมวด:** แสดง % context จริงจาก Qoder พร้อมแถบสัดส่วน (Assistant, Tool Results, User Input, Subagent, Checkpoint, System Prompt, System Tools, MCP Tools, Skills, User Rules)
  - *Real context % from Qoder plus a 10-category token composition bar and breakdown.*
- **ติดตาม Credits:** แสดงจำนวน credits และคำขอของแชทนี้ / 5 ชม. ล่าสุด / 7 วันล่าสุด (อ่านจาก log ในเครื่อง)
  - *Tracks credits and request counts for the current chat, last 5 hours, and last 7 days from local logs.*
- **ตามแชทที่กำลังเปิดดู (Visible-Chat Tracking):** อ่านจาก `renderer.log` ของ Qoder เพื่อให้ข้อมูลตรงกับแชทที่เปิดอยู่จริง พร้อมปุ่ม ↻ รีเฟรชทันที
  - *Follows the currently visible chat via Qoder's `renderer.log`, with a ↻ manual refresh button.*
- **ปรับตำแหน่งได้ & ใช้งานสะดวก:** ลากได้ทั้งการ์ดและ badge, มี Tray icon และรองรับการเปิดพร้อม Windows (opt-in)
  - *Draggable card and badge with saved position, system tray icon, and opt-in Windows auto-start.*
- **ทำงานออฟไลน์ 100%:** อ่านเฉพาะไฟล์ในเครื่อง ไม่มีการเชื่อมต่ออินเทอร์เน็ต และไม่ดัดแปลงไฟล์ของ Qoder
  - *100% offline: reads local files only, makes no network requests, and never modifies Qoder.*

---

## ความต้องการของระบบ / Requirements

- **OS:** Windows 10 / 11 (x64)
- **App:** Qoder Desktop (ทดสอบกับ v0.5.3; ต้องมีไฟล์ session ในเครื่อง / *tested on v0.5.3; requires local chat session files*)
- **Runtime:** ไม่ต้องติดตั้ง Node.js หรือ Electron แยก — ไฟล์ ZIP มี runtime ครบพร้อมใช้งาน / *No separate Node.js or Electron installation required — standalone portable build.*

---

## เริ่มใช้งาน / Quick Start

1. ดาวน์โหลดและแตกไฟล์ [`QoderContextOverlay-v1.0.0-win64.zip`](https://github.com/lodchong-studio/qoder-context-overlay/releases/download/v1.0.0/QoderContextOverlay-v1.0.0-win64.zip)
   - *Download and unzip `QoderContextOverlay-v1.0.0-win64.zip`.*
2. เปิด **Qoder Desktop** ก่อน
   - *Launch **Qoder Desktop** first.*
3. ดับเบิลคลิก **`QoderContextOverlay.exe`** *(หากขึ้น Windows SmartScreen ให้กด **More info → Run anyway**)*
   - *Double-click **`QoderContextOverlay.exe`** (if Windows SmartScreen appears, click **More info → Run anyway**).*
4. จะมี badge เล็ก ๆ ปรากฏที่มุมขวาล่าง **ภายในหน้าต่าง Qoder** — เอาเมาส์ไปชี้เพื่อกางการ์ด
   - *A small badge appears at the bottom-right **inside the Qoder window** — hover over it to expand the card.*
5. ปิดแอปได้ด้วยการคลิกขวาที่ badge หรือ tray icon → **ออก**
   - *Exit anytime via right-click on the badge or system tray icon → **ออก (Exit)**.*

---

## การใช้งาน / Usage

- **Hover badge** → การ์ด Context Window กางขึ้น; เลื่อนเมาส์ออก → หุบอัตโนมัติ
  - *Hover the badge to expand the Context Window card; move the cursor away to collapse.*
- **ลากเพื่อย้ายตำแหน่ง / Drag to move** → ลากได้ทั้งการ์ดและ badge (ระบบจะจำตำแหน่งและล็อกให้อยู่ในกรอบหน้าต่าง Qoder)
  - *Drag either the card or badge to reposition; position is saved and clamped within Qoder's window bounds.*
- **↻ มุมขวาบนของการ์ด / Refresh button** → รีเฟรชข้อมูลแชทที่กำลังเปิดอยู่ทันที
  - *Click ↻ in the top-right corner of the card to force-refresh the active chat.*
- **คลิกขวาที่ badge / Right-click badge** → รีเฟรช / ซ่อน / รีเซ็ตตำแหน่ง / ออก
  - *Refresh / Hide / Reset position / Exit.*
- **Tray icon** (มุมขวาล่างของ Windows) → แสดง/ซ่อน, เริ่มพร้อม Windows, รีเฟรช, ออก
  - *Show/Hide, Start with Windows, Refresh, Exit.*

### เริ่มพร้อม Windows / Auto-start

คลิกขวาที่ **Tray icon** → ติ๊ก **"เริ่มพร้อม Windows"** *(ปิดได้ด้วยการเอาติ๊กออก — ค่าเริ่มต้นไม่ได้เปิดไว้)*

*Right-click the **Tray icon** → toggle **"เริ่มพร้อม Windows"** (disabled by default; opt-in).*

---

## ความเป็นส่วนตัว / Privacy

- อ่านเฉพาะไฟล์ในเครื่อง: `~/.qoder/projects`, log/settings ของ Qoder และไฟล์กฎของ workspace
  - *Reads local files only: `~/.qoder/projects`, Qoder logs/settings, and workspace rules.*
- **ไม่มีการเชื่อมต่ออินเทอร์เน็ต และไม่ส่งข้อมูลใด ๆ ออกนอกเครื่อง**
  - ***No internet connection and zero telemetry** — no data ever leaves your machine.*
- ไม่แก้ไขไฟล์โปรแกรม Qoder; ทำงานเป็นโปรเซสแยกที่ผูกหน้าต่าง (Win32 owner window) เท่านั้น
  - *Does not patch or modify Qoder; runs as a separate process attached via Win32 owner window.*
- ข้อมูลตั้งค่า/ตำแหน่ง/log ของ overlay เก็บอยู่ที่ `%APPDATA%\QoderContextOverlay` *(ลบโฟลเดอร์นี้เพื่อรีเซ็ต)*
  - *Overlay settings, window position, and logs are stored in `%APPDATA%\QoderContextOverlay` (delete to reset).*

> **หมายเหตุ / Note:** ตัวเลข token ต่อหมวดเป็น **การประมาณจากขนาดข้อความ**; ค่า `% context` เป็นค่าจริงจาก Qoder; ส่วน credits 5 ชม./7 วัน อ่านจาก log ในเครื่อง (ไม่ใช่โควต้าทางการ)
>
> *Per-category token counts are estimated from message size; the overall context % is read directly from Qoder; 5h/7d credits are aggregated from local logs (not an official quota API).*

---

## ข้อจำกัดและแก้ปัญหา / Limitations & Troubleshooting

- **ไม่เห็น badge / Badge not visible** — เปิด Qoder ก่อนแล้วรอ ~1–2 วินาที หรือตรวจที่ tray icon > รีเฟรช หากเปิด Qoder แบบ Run as administrator ต้องเปิด overlay ด้วยสิทธิ์เดียวกัน (หรือปิด admin ทั้งคู่)
  - *Open Qoder first and wait 1–2s, or use tray > Refresh. If Qoder runs as Administrator, run the overlay at the same elevation (or run both non-elevated).*
- **ข้อมูลไม่เปลี่ยนตามแชท / Chat not updating** — กดปุ่ม ↻; แชทแบบ cloud-only ที่ไม่มีไฟล์ในเครื่องจะแสดง "ไม่พบไฟล์ของแชทที่เปิดอยู่"
  - *Click ↻. Cloud-only chats without a local transcript in `~/.qoder/projects` cannot be read locally.*
- **การ์ดไม่ขยับตามหน้าต่าง Qoder / Card doesn't follow window** — รอ ~1 วินาที (poll ทุก 250ms) แล้วกดรีเฟรช; หากย้ายหน้าต่างข้ามจออาจต้องลากจัดตำแหน่งใหม่
  - *Wait ~1s (250ms polling) and refresh; moving across monitors may require re-dragging.*
- **มี badge สองอัน / Duplicate badges** — อย่าเปิดเวอร์ชัน dev และ packaged พร้อมกัน ปิดตัวที่ไม่ใช้จาก tray icon
  - *Do not run dev and packaged instances at the same time.*
- **Windows SmartScreen** — ไฟล์ `.exe` ไม่ได้ code-sign ให้กด **More info → Run anyway**
  - *The `.exe` is unsigned; click **More info → Run anyway**.*
- **Qoder อัปเดตแล้วไม่ทำงาน / Breaks after Qoder update** — รูปแบบ `renderer.log` หรือชื่อหน้าต่างอาจเปลี่ยน สามารถเปิด Issue แจ้งไว้ได้ครับ
  - *Qoder updates may change the `renderer.log` format or window title; please open an issue.*

---

## ถอนการติดตั้ง / Uninstall

1. Tray icon → เอาติ๊ก **"เริ่มพร้อม Windows"** ออก / *Uncheck "Start with Windows" in the tray menu.*
2. Tray icon → **ออก** / *Exit the app from the tray menu.*
3. ลบโฟลเดอร์ที่แตกไฟล์ / *Delete the extracted folder.*
4. *(ทางเลือก / Optional)* ลบ `%APPDATA%\QoderContextOverlay` / *Delete `%APPDATA%\QoderContextOverlay`.*

---

## สัญญาอนุญาต / License

MIT License — ดูรายละเอียดใน [LICENSE](LICENSE). ใช้ Electron/Chromium ภายใต้สัญญาอนุญาตของเจ้าของแต่ละราย (ไฟล์ LICENSE ของ runtime อยู่ในโฟลเดอร์แอป)

MIT License — see [LICENSE](LICENSE). Bundles Electron/Chromium under their respective licenses (included in the packaged app folder).

ไม่มีความเกี่ยวข้องกับ Qoder หรือ Google; เป็นเครื่องมือเสริมที่อ่านข้อมูลในเครื่องเท่านั้น
Not affiliated with Qoder or Google. Tested with Qoder Desktop v0.5.3 on Windows 11 x64.
