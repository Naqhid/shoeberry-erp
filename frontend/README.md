# TexNode PLM — React + TypeScript + Tailwind frontend

This frontend has been converted to React-rendered TSX pages. It does not load a separate HTML mockup shell or a mockup JavaScript renderer.

## Run
1. `npm install`
2. Start the existing backend on `http://localhost:3001`
3. `npm run dev`

Vite proxies `/api` and `/uploads` to port 3001. Configure `VITE_API_BASE` only if you change the API setup.

## Structure
- `src/App.tsx`: React application shell, navigation, responsive sidebar and master accordion.
- `src/pages/*.tsx`: separate React TSX page implementations for the PLM modules.
- `src/pages/master/*.tsx`: separate TSX file for each of the 16 master forms.
- `src/pages/master/MasterFormPage.tsx`: shared master CRUD, search, sort, status, effective date, additional rules and toast integration.
- `src/components`: reusable page UI and toast provider.

All non-master modules use local demonstration records. Master pages use `/api/masters/<table>` endpoints from the existing backend. Keep backend `.env` in the backend project; this ZIP is frontend only.
