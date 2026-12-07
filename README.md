# Qoder Context Overlay v1.0.0

Overlay เล็ก ๆ สำหรับ **Qoder Desktop** — เอาเมาส์ชี้แล้วดู **Context Window**, token แยกหมวด, credits และอัตราการใช้ของแชทที่กำลังเปิดอยู่ โดยไม่ต้องสลับหน้าต่าง

A small companion overlay for **Qoder Desktop** (Windows). Hover the badge to see the current chat's context window, token composition, credits and usage. It attaches to the Qoder window and follows the visible chat.

---

## ความต้องการ / Requirements

- Windows 10/11 (x64)
- Qoder Desktop (ทดสอบกับ v0.5.3; ต้องมีไฟล์ session ในเครื่อง)
- ไม่ต้องติดตั้ง Node.js หรือ Electron แยก — ไฟล์ที่แจกมี runtime ครบ

---

## เริ่มใช้งาน / Quick start

1. แตกไฟล์ ZIP
2. เปิด **Qoder Desktop** ก่อน
3. ดับเบิลคลิก **`QoderContextOverlay.exe`**
4. จะมี badge เล็ก ๆ ที่มุมขวาล่าง **ในหน้าต่าง Qoder** — เอาเมาส์ไปชี้เพื่อกางการ์ด
5. ปิดด้วยการคลิกขวาที่ badge หรือ tray icon → **ออก**

## การใช้งาน / Using it

- **Hover badge** → การ์ด Context Window กางขึ้น; เมาส์ออก → หุบ
- **ลาก** ได้ทั้งการ์ดและ badge เพื่อย้ายตำแหน่ง (ตำแหน่งจำไว้ และถูกล็อกให้อยู่ในกรอบ Qoder)
- **↻ มุมขวาบนของการ์ด** → รีเฟรชแชทที่กำลังเปิดอยู่ทันที
- **คลิกขวาที่ badge** → รีเฟรช / ซ่อน / รีเซ็ตตำแหน่ง / ออก
- **Tray icon** (มุมขวาล่างของ Windows) → แสดง/ซ่อน, เริ่มพร้อม Windows, รีเฟรช, ออก
- overlay จะ **ตามแชทที่คุณกำลังเปิดดู** (อ่านจาก log ของ Qoder) ไม่ใช่แชทที่เพิ่งรันล่าสุด; ถ้าไม่เปลี่ยนตาม กด ↻

### เริ่มพร้อม Windows / Auto-start

Tray icon → ติ๊ก **"เริ่มพร้อม Windows"** (ปิดได้ด้วยการเอาติ๊กออก) — ไม่ได้เปิดให้อัตโนมัติโดยค่าเริ่มต้น

---

## ความเป็นส่วนตัว / Privacy

- อ่านเฉพาะไฟล์ในเครื่อง: `~/.qoder/projects`, log/settings ของ Qoder และไฟล์กฎของ workspace
- **ไม่มีการเชื่อมต่ออินเทอร์เน็ต และไม่ส่งข้อมูลออกไป**
- ไม่แก้ไฟล์แอป Qoder; overlay เป็นโปรแกรมแยกที่ผูก (owner window) กับหน้าต่าง Qoder เท่านั้น
- ข้อมูลตั้งค่า/ตำแหน่ง/로그ของ overlay อยู่ที่ `%APPDATA%\QoderContextOverlay` (ลบโฟลเดอร์นี้เพื่อรีเซ็ต)

> หมายเหตุ: ตัวเลข token ต่อหมวดเป็น **การประมาณจากขนาดข้อความ**; % context เป็นค่าจริงจาก Qoder; credits 5 ชม./7 วัน อ่านจาก log ในเครื่อง (ไม่ใช่โควต้าทางการ)

---

## แก้ปัญหา / Troubleshooting

- **ไม่เห็น badge** — เปิด Qoder ก่อนแล้วรอ ~1–2 วินาที; ดู tray icon; คลิกขวาที่ badge > รีเฟรช. ถ้าเปิด Qoder แบบ Run as administrator อยู่ ให้เปิด overlay ในระดับสิทธิ์เดียวกัน (หรือปิด admin ทั้งคู่)
- **ข้อมูลไม่เปลี่ยนตามแชท** — กด ↻; แชทแบบ cloud-only ที่ไม่มีไฟล์ในเครื่องจะแสดง "ไม่พบไฟล์ของแชทที่เปิดอยู่"
- **การ์ดไม่ขยับตามหน้าต่าง Qoder** — รอ 1 วิ (มีการ poll ทุก 250ms) แล้วลองรีเฟรช; ถ้า Qoder ถูกย้ายจอ อาจต้องลากการ์ดใหม่
- **มี badge สองอัน** — อย่าเปิดทั้งเวอร์ชัน dev (โฟลเดอร์ซอร์ส) และเวอร์ชัน packaged พร้อมกัน; tray > ออก ตัวที่ไม่ใช้
- **Windows SmartScreen** — ไฟล์ .exe ไม่ได้ code-sign; กด **More info → Run anyway**
- **Qoder อัปเดตแล้วไม่ทำงาน** — รูปแบบ log/ชื่อหน้าต่างอาจเปลี่ยน; เปิด issue/แจ้งผู้ทำ overlay

---

## ถอนการติดตั้ง / Uninstall

1. Tray icon → เอาติ๊ก "เริ่มพร้อม Windows" ออก
2. Tray icon → **ออก**
3. ลบโฟลเดอร์ที่แตกไฟล์
4. (ทางเลือก) ลบ `%APPDATA%\QoderContextOverlay`

---

## เครดิต / License

MIT License — ดู [LICENSE](LICENSE). ใช้ Electron/Chromium ภายใต้สัญญาอนุญาตของเจ้าของแต่ละราย (ไฟล์ LICENSE ของ runtime อยู่ในโฟลเดอร์แอป)

ไม่มีความเกี่ยวข้องกับ Qoder/Google; เป็นเครื่องมือเสริมที่อ่านข้อมูลในเครื่องเท่านั้น
Tested with Qoder Desktop v0.5.3 on Windows 11 x64.
