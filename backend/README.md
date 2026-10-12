# TexNode PLM — Updated Backend Source

This package combines your existing whole backend source (`src/db.ts`, `src/server.ts`) with the NPD Request API and MySQL BLOB image storage.

## Included
- Existing 16 Master Data endpoints (preserved from your uploaded backend)
- Existing `/api/health` endpoint
- Existing `/uploads` static route and master image upload behavior
- NPD Request CRUD and approval endpoints
- NPD image uploads stored as MySQL BLOBs, with image retrieval and deletion endpoints

## Integrate into your current project
1. Back up your current backend folder.
2. Copy the `src` folder from this ZIP into your backend, merging folders. These `src/db.ts` and `src/server.ts` files are based on the `src.zip` you supplied and include the NPD route registration.
3. Ensure your existing project dependencies include `express`, `cors`, `multer`, `mysql2`, and `dotenv`, plus whatever TypeScript runtime/build tools your project already uses. Do not replace your package.json with an unrelated one.
4. Set your existing `.env` database values (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) and `PORT` as needed.
5. Run `sql/npd_request_schema.sql` against the same MySQL database configured in `.env`.
6. Restart the backend and test `GET /api/health`, then `GET /api/npd-requests`.

## NPD API
- `GET /api/npd-requests?limit=50`
- `GET /api/npd-requests/:id`
- `POST /api/npd-requests`
- `PUT /api/npd-requests/:id`
- `PATCH /api/npd-requests/:id/approval`
- `POST /api/npd-requests/:id/attachments` — multipart FormData field `images`, up to 10 images, 15 MB each
- `GET /api/npd-requests/:requestId/images/:imageId`
- `DELETE /api/npd-requests/:requestId/images/:imageId`

Allowed image MIME types: JPEG, PNG, WEBP, GIF. Uploaded image bytes are stored in the `npd_request_images.image_data` MEDIUMBLOB column, not written to disk.

## Important
- This ZIP is based on the two files in the `src.zip` you uploaded. That upload did not include `package.json`, `tsconfig.json`, frontend code, or other project files, so those are not included here.
- Existing Master Data APIs are retained. NPD schema must be imported before calling NPD endpoints.
- The route uses the same `pool` export from `src/db.ts`; it does not create a second database connection.
- Do not overwrite your full project configuration with a new package.json. Keep your original project settings.
