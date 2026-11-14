import express from "express";
import cors from "cors";
import compression from "compression";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { pool } from "./db.js";
import npdRequestsRouter from "./routes/npdRequests.js";
import materialRequestsRouter from "./routes/materialRequests.js";
import stylesRouter from "./routes/styles.js";
import sampleMaterialsRouter from "./routes/sampleMaterials.js";
import sampleProductionRouter from "./routes/sampleProduction.js";
import testingQcRouter from "./routes/testingQc.js";
import customerFeedbackRouter from "./routes/customerFeedback.js";
import samplePlanningRouter from "./routes/samplePlanning.js";
import techSpecificationsRouter from "./routes/techSpecifications.js";
import bomRouter from "./routes/bom.js";
import techPacksRouter from "./routes/techPacks.js";
import authRouter from "./routes/auth.js";
import usersRouter from "./routes/users.js";
import reportsRouter from "./routes/reports.js";

const app = express();
const PORT = Number(process.env.PORT || 3001);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, "../uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safe = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
    cb(null, safe);
  }
});
const imageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPG, PNG, WEBP and GIF images are allowed."));
  }
});

app.use(compression());
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(uploadDir, { maxAge: "7d" }));

// Authentication (login, current user) and admin user/role management.
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);

// NPD Request CRUD, approvals, and MySQL BLOB image attachments.
app.use("/api/npd-requests", npdRequestsRouter);

// Material Request CRUD + role-based approvals.
app.use("/api/material-requests", materialRequestsRouter);

// Style & Colourways: style records, colourway image library (BLOB).
app.use("/api/styles", stylesRouter);

// Sample materials: material records with swatch image (BLOB).
app.use("/api/sample-materials", sampleMaterialsRouter);

// Sample production: production entries per sample plan.
app.use("/api/sample-production", sampleProductionRouter);

// Testing & QC: QC results per sample reference + test standard.
app.use("/api/testing-qc", testingQcRouter);

// Customer Feedback: review records per submitted sample.
app.use("/api/customer-feedback", customerFeedbackRouter);

// Sample planning: plans per NPD request + style with ordered activities.
app.use("/api/sample-planning", samplePlanningRouter);

// Tech specifications: versioned per style, locked once submitted, approved via Approvals & Release.
app.use("/api/tech-specifications", techSpecificationsRouter);

// BOM / BOT: BOM lines and tooling checklist per style.
app.use("/api/bom", bomRouter);

// Tech packs: versioned per style with the PDF stored in MySQL; approved via Approvals & Release.
app.use("/api/tech-packs", techPacksRouter);

// Reports & Analytics: read-only report data (e.g. planning Gantt chart).
app.use("/api/reports", reportsRouter);

const masters = {
  plm_ped_setup: { search: ['code', 'name', 'business_unit', 'additional_rules'], sort: ['id', 'code', 'name', 'business_unit', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'business_unit', 'status', 'effective_from', 'additional_rules'] },
  plm_customer_brand: { search: ['code', 'name', 'customer_style_numbering_rule', 'additional_rules'], sort: ['id', 'code', 'name', 'customer_style_numbering_rule', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'customer_style_numbering_rule', 'status', 'effective_from', 'additional_rules'] },
  plm_material_components: { search: ['code', 'description', 'uom', 'image_swatch_reference', 'additional_rules'], sort: ['id', 'code', 'description', 'uom', 'image_swatch_reference', 'status', 'effective_from', 'created_at'], fields: ['code', 'description', 'uom', 'image_swatch_reference', 'status', 'effective_from', 'additional_rules'] },
  plm_npd_stages: { search: ['code', 'name', 'sequence', 'additional_rules'], sort: ['id', 'code', 'name', 'sequence', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'sequence', 'status', 'effective_from', 'additional_rules'] },
  plm_sample_types: { search: ['code', 'description', 'default_quantity_pairs', 'additional_rules'], sort: ['id', 'code', 'description', 'default_quantity_pairs', 'status', 'effective_from', 'created_at'], fields: ['code', 'description', 'default_quantity_pairs', 'status', 'effective_from', 'additional_rules'] },
  plm_npd_activities: { search: ['code', 'name', 'standard_lead_time_days', 'additional_rules'], sort: ['id', 'code', 'name', 'standard_lead_time_days', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'standard_lead_time_days', 'status', 'effective_from', 'additional_rules'] },
  plm_department_teams: { search: ['code', 'name', 'department_head', 'additional_rules'], sort: ['id', 'code', 'name', 'department_head', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'department_head', 'status', 'effective_from', 'additional_rules'] },
  plm_user_role_master: { search: ['user_id', 'employee_name', 'department', 'additional_rules'], sort: ['id', 'user_id', 'employee_name', 'department', 'status', 'effective_from', 'created_at'], fields: ['user_id', 'employee_name', 'department', 'status', 'effective_from', 'additional_rules'] },
  plm_approval_matrix: { search: ['workflow', 'approval_level', 'approver_role', 'additional_rules'], sort: ['id', 'workflow', 'approval_level', 'approver_role', 'status', 'effective_from', 'created_at'], fields: ['workflow', 'approval_level', 'approver_role', 'status', 'effective_from', 'additional_rules'] },
  plm_size_ranges: { search: ['code', 'sizing_system', 'size_values_grading_chart', 'additional_rules'], sort: ['id', 'code', 'sizing_system', 'size_values_grading_chart', 'status', 'effective_from', 'created_at'], fields: ['code', 'sizing_system', 'size_values_grading_chart', 'status', 'effective_from', 'additional_rules'] },
  plm_colourways: { search: ['code', 'name', 'colour_reference_pantone', 'additional_rules'], sort: ['id', 'code', 'name', 'colour_reference_pantone', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'colour_reference_pantone', 'status', 'effective_from', 'additional_rules'] },
  plm_construction_processes: { search: ['code', 'construction_type', 'operation_sequence', 'additional_rules'], sort: ['id', 'code', 'construction_type', 'operation_sequence', 'status', 'effective_from', 'created_at'], fields: ['code', 'construction_type', 'operation_sequence', 'status', 'effective_from', 'additional_rules'] },
  plm_test_standards: { search: ['code', 'name', 'acceptance_criteria', 'additional_rules'], sort: ['id', 'code', 'name', 'acceptance_criteria', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'acceptance_criteria', 'status', 'effective_from', 'additional_rules'] },
  plm_supplier_master: { search: ['code', 'name', 'approved_material_categories', 'additional_rules'], sort: ['id', 'code', 'name', 'approved_material_categories', 'status', 'effective_from', 'created_at'], fields: ['code', 'name', 'approved_material_categories', 'status', 'effective_from', 'additional_rules'] },
  plm_uom_master: { search: ['code', 'description', 'conversion_factor', 'additional_rules'], sort: ['id', 'code', 'description', 'conversion_factor', 'status', 'effective_from', 'created_at'], fields: ['code', 'description', 'conversion_factor', 'status', 'effective_from', 'additional_rules'] },
  plm_document_types: { search: ['code', 'document_type', 'mandatory_at_stage', 'additional_rules'], sort: ['id', 'code', 'document_type', 'mandatory_at_stage', 'status', 'effective_from', 'created_at'], fields: ['code', 'document_type', 'mandatory_at_stage', 'status', 'effective_from', 'additional_rules'] },
} as const;

type MasterName = keyof typeof masters;
const masterNames = Object.keys(masters) as MasterName[];
const isMaster = (value: string): value is MasterName => masterNames.includes(value as MasterName);
const quote = (name: string) => `\`${name}\``;

app.get("/api/health", async (_req, res) => {
  try { const [rows] = await pool.query("SELECT VERSION() AS version"); res.json({ ok:true, database:process.env.DB_NAME||"shoeberry_erp", mysql:rows }); }
  catch (error) { res.status(500).json({ok:false,message:"Database connection failed",error:String(error)}); }
});

for (const table of masterNames) {
  app.get(`/api/masters/${table}`, async (req,res) => {
    try {
      const page=Math.max(Number(req.query.page)||1,1);
      const limit=Math.min(Math.max(Number(req.query.limit)||25,1),100);
      const offset=(page-1)*limit;
      const search=String(req.query.search||"").trim();
      const requestedSort=String(req.query.sort||"id");
      const sort=masters[table].sort.includes(requestedSort as never)?requestedSort:"id";
      const direction=String(req.query.direction||"desc").toLowerCase()==="asc"?"ASC":"DESC";
      const params: unknown[]=[];
      let where="";
      if(search){ where=`WHERE ${masters[table].search.map(f=>`${quote(f)} LIKE ?`).join(" OR ")}`; params.push(...masters[table].search.map(()=>`%${search}%`)); }
      const [countRows]=await pool.query(`SELECT COUNT(*) AS total FROM ${quote(table)} ${where}`,params);
      const total=Number((countRows as {total:number}[])[0]?.total||0);
      const [rows]=await pool.query(`SELECT * FROM ${quote(table)} ${where} ORDER BY ${quote(sort)} ${direction} LIMIT ? OFFSET ?`,[...params,limit,offset]);
      res.json({data:rows,pagination:{page,limit,total,totalPages:Math.ceil(total/limit)},sort:{field:sort,direction:direction.toLowerCase()},search});
    } catch(error){ res.status(500).json({message:`Unable to load ${table}`,error:String(error)}); }
  });

  app.get(`/api/masters/${table}/:id`, async (req,res) => {
    try { const [rows]=await pool.query(`SELECT * FROM ${quote(table)} WHERE id=?`,[req.params.id]); const row=(rows as any[])[0]; if(!row)return res.status(404).json({message:"Record not found"}); res.json(row); }
    catch(error){res.status(500).json({message:`Unable to load ${table}`,error:String(error)});}
  });

  app.post(`/api/masters/${table}`, imageUpload.single("image"), async (req,res) => {
    try {
      const body={...(req.body as Record<string,unknown>)};
      const allowed=masters[table].fields;
      for(const key of Object.keys(body)) if(!allowed.includes(key as never)) delete body[key];
      if(req.file) body.image_url=`/uploads/${req.file.filename}`;
      delete body.id; delete body.created_at; delete body.updated_at;
      const columns=Object.keys(body);
      if(!columns.length)return res.status(400).json({message:"No fields supplied"});
      const values=columns.map(c=>body[c]) as any[];
      const [result]=await pool.execute(`INSERT INTO ${quote(table)} (${columns.map(quote).join(",")}) VALUES (${columns.map(()=>"?").join(",")})`,values);
      const insertId=(result as {insertId:number}).insertId;
      const [rows]=await pool.query(`SELECT * FROM ${quote(table)} WHERE id=?`,[insertId]);
      res.status(201).json((rows as any[])[0]);
    } catch(error){res.status(400).json({message:`Unable to create ${table}`,error:String(error)});}
  });

  app.put(`/api/masters/${table}/:id`, imageUpload.single("image"), async (req,res) => {
    try {
      const body={...(req.body as Record<string,unknown>)};
      const allowed=masters[table].fields;
      for(const key of Object.keys(body)) if(!allowed.includes(key as never)) delete body[key];
      if(req.file) body.image_url=`/uploads/${req.file.filename}`;
      delete body.id; delete body.created_at; delete body.updated_at;
      const columns=Object.keys(body);
      if(!columns.length)return res.status(400).json({message:"No fields supplied"});
      await pool.execute(`UPDATE ${quote(table)} SET ${columns.map(c=>`${quote(c)}=?`).join(",")} WHERE id=?`,[...columns.map(c=>body[c]),req.params.id] as any[]);
      const [rows]=await pool.query(`SELECT * FROM ${quote(table)} WHERE id=?`,[req.params.id]);
      res.json((rows as any[])[0]);
    } catch(error){res.status(400).json({message:`Unable to update ${table}`,error:String(error)});}
  });

  app.delete(`/api/masters/${table}/:id`, async (req,res) => {
    try { await pool.execute(`DELETE FROM ${quote(table)} WHERE id=?`,[req.params.id]); res.status(204).send(); }
    catch(error){res.status(400).json({message:"Cannot delete this record; it may be referenced by another record."});}
  });
}

app.use((error: any,_req: express.Request,res: express.Response,_next: express.NextFunction)=>{
  if(error?.code==="LIMIT_FILE_SIZE") return res.status(400).json({message:"Image must be 5 MB or smaller."});
  if(error?.message?.includes("Only JPG")) return res.status(400).json({message:error.message});
  res.status(500).json({message:"Unexpected server error",error:String(error)});
});

app.listen(PORT,()=>console.log(`Shoeberry API: http://localhost:${PORT}`));
