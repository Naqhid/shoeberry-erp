# Shoeberry ERP — Master Forms (TexNode Mockup Theme)

This build implements only the Master Data forms in the supplied TexNode footwear PLM mockup. It uses React + TypeScript + Tailwind, Express/Node, and MySQL 8.

## Master forms included
PED Setup; Customer / Brand; Material / Components; NPD Stage; Sample Type; NPD Activity; Department / Team; User / Role; Approval Matrix; Size Range; Colourway; Construction / Process; Test Standard; Supplier; Unit of Measure; Document Type.

## Setup
1. Keep your existing `backend/.env` (not included in this archive).
2. Apply `database/003_mockup_master_forms.sql` to your existing `shoeberry_erp` database. It uses `CREATE TABLE IF NOT EXISTS` and adds only missing columns.
3. In `backend`, run `npm install` then `npm run dev`.
4. In `frontend`, run `npm install` then `npm run dev`.
5. Open `http://localhost:5173`.

Master list loading is lazy per selected form; search, sorting and pagination use each form's backend endpoint. Add/Edit are separate pages and image uploads are supported (JPG/PNG/WEBP/GIF up to 5 MB). Theme colors match the supplied mockup: navy, muted blue, warm gold, and cool grey.
