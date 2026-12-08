// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();
const statuses = ["Not Started", "In Progress", "Completed", "Blocked"];
const dateOnly = value => value ? String(value).slice(0, 10) : null;
const shapeActivity = row => ({
  id: Number(row.id), title: row.title, department: row.department || "",
  owner: row.owner || "", startDate: dateOnly(row.start_date), dueDate: dateOnly(row.due_date), status: row.status,
  sortOrder: Number(row.sort_order || 0), leadDays: Number(row.lead_time_days || 0),
});
const leadOf = a => { const n = Math.floor(Number(a.leadDays)); return Number.isFinite(n) && n > 0 && n < 100000 ? n : 0; };
const shapePlan = row => ({
  id: Number(row.id), npdRequestId: row.request_code, styleId: Number(row.style_id),
  styleNumber: row.style_number, styleName: row.style_name,
  stage: row.sample_stage, responsibleDeveloper: row.responsible_developer || "",
  plannedCompletionDate: dateOnly(row.planned_completion_date),
});

router.get("/options", async (_req, res) => {
  try {
    const [npdRows] = await pool.query(
      `SELECT id, request_code, customer, status FROM npd_requests ORDER BY created_at DESC LIMIT 500`
    );
    const [styleRows] = await pool.query(
      `SELECT id, style_number, style_name, brand, status FROM styles ORDER BY updated_at DESC LIMIT 500`
    );
    res.json({
      npdRequests: npdRows.map(r => ({ id:Number(r.id), value:r.request_code, label:`${r.request_code} · ${r.customer}` })),
      styles: styleRows.map(r => ({ id:Number(r.id), value:r.style_number, styleName:r.style_name, label:`${r.style_number} · ${r.style_name}` })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error:"Could not load NPD requests and styles. Ensure the NPD and Styles migrations have been applied." });
  }
});

router.get("/", async (req, res) => {
  try {
    // Server-side pagination when ?page= is supplied: { data, pagination }. Otherwise all plans: { data }.
    const paged = req.query.page !== undefined;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 100);
    const search = String(req.query.search || "").trim();
    const params = [];
    let where = "";
    if (search) {
      where = "WHERE n.request_code LIKE ? OR s.style_number LIKE ? OR s.style_name LIKE ? OR p.responsible_developer LIKE ? OR p.sample_stage LIKE ?";
      params.push(...Array(5).fill(`%${search}%`));
    }
    const from = `FROM sample_plans p JOIN npd_requests n ON n.id=p.npd_request_id JOIN styles s ON s.id=p.style_id ${where}`;
    let total = 0;
    if (paged) {
      const [countRows] = await pool.query(`SELECT COUNT(*) AS total ${from}`, params);
      total = Number(countRows[0]?.total || 0);
    }
    const [rows] = await pool.query(
      `SELECT p.*, n.request_code, s.style_number, s.style_name ${from}
       ORDER BY p.updated_at DESC, p.id DESC ${paged ? "LIMIT ? OFFSET ?" : ""}`,
      paged ? [...params, limit, (page - 1) * limit] : params
    );
    const ids = rows.map(r=>r.id);
    let activities = [];
    if (ids.length) {
      const [a] = await pool.query(
        `SELECT * FROM sample_plan_activities WHERE sample_plan_id IN (?) ORDER BY sort_order, id`, [ids]
      );
      activities = a;
    }
    const byPlan = new Map();
    for (const a of activities) {
      const key=Number(a.sample_plan_id);
      if(!byPlan.has(key))byPlan.set(key,[]);
      byPlan.get(key).push(shapeActivity(a));
    }
    const data = rows.map(r=>({...shapePlan(r),activities:byPlan.get(Number(r.id))||[]}));
    res.json(paged
      ? { data, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } }
      : { data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error:"Could not fetch sample plans. Run 008_sample_planning.sql." });
  }
});

router.get("/:id", async (req,res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, n.request_code, s.style_number, s.style_name
       FROM sample_plans p JOIN npd_requests n ON n.id=p.npd_request_id
       JOIN styles s ON s.id=p.style_id WHERE p.id=?`, [req.params.id]
    );
    if(!rows.length)return res.status(404).json({error:"Sample plan not found."});
    const [activities] = await pool.query(
      `SELECT * FROM sample_plan_activities WHERE sample_plan_id=? ORDER BY sort_order,id`, [req.params.id]
    );
    res.json({...shapePlan(rows[0]),activities:activities.map(shapeActivity)});
  } catch(error){console.error(error);res.status(500).json({error:"Could not load sample plan."});}
});

async function persist(req,res,isUpdate){
 const b=req.body||{};
 if(!b.npdRequestId||!b.styleId||!b.plannedCompletionDate)
  return res.status(400).json({error:"NPD Request, style and planned completion date are required."});
 if(!Array.isArray(b.activities))return res.status(400).json({error:"Activities must be an array."});
 for(const a of b.activities){
  if(!String(a.title||"").trim())return res.status(400).json({error:"Every activity must have a title."});
  if(!statuses.includes(a.status||"Not Started"))return res.status(400).json({error:"Invalid activity status."});
 }
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [npd]=await conn.query("SELECT id FROM npd_requests WHERE request_code=?",[b.npdRequestId]);
  if(!npd.length){await conn.rollback();return res.status(400).json({error:"Selected NPD Request does not exist."});}
  const [style]=await conn.query("SELECT id FROM styles WHERE id=?",[b.styleId]);
  if(!style.length){await conn.rollback();return res.status(400).json({error:"Selected style does not exist."});}
  let id=Number(req.params.id);
  if(isUpdate){
   const [result]=await conn.execute(
    `UPDATE sample_plans SET npd_request_id=?,style_id=?,sample_stage=?,responsible_developer=?,planned_completion_date=? WHERE id=?`,
    [npd[0].id,b.styleId,b.stage||"Proto 1",b.responsibleDeveloper||"",b.plannedCompletionDate,id]);
   if(!result.affectedRows){const [exists]=await conn.query("SELECT id FROM sample_plans WHERE id=?",[id]);if(!exists.length){await conn.rollback();return res.status(404).json({error:"Sample plan not found."});}}
   await conn.execute("DELETE FROM sample_plan_activities WHERE sample_plan_id=?",[id]);
  }else{
   const [result]=await conn.execute(
    `INSERT INTO sample_plans (npd_request_id,style_id,sample_stage,responsible_developer,planned_completion_date) VALUES (?,?,?,?,?)`,
    [npd[0].id,b.styleId,b.stage||"Proto 1",b.responsibleDeveloper||"",b.plannedCompletionDate]);
   id=result.insertId;
  }
  for(let i=0;i<b.activities.length;i++){
   const a=b.activities[i];
   await conn.execute(
    `INSERT INTO sample_plan_activities (sample_plan_id,title,department,owner,start_date,due_date,lead_time_days,status,sort_order) VALUES (?,?,?,?,?,?,?,?,?)`,
    [id,String(a.title).trim(),a.department||"",a.owner||"",a.startDate||null,a.dueDate||null,leadOf(a),statuses.includes(a.status)?a.status:"Not Started",i+1]);
  }
  await conn.commit();
  res.status(isUpdate?200:201).json({id,message:"Sample plan saved."});
 }catch(error){await conn.rollback();console.error(error);res.status(error.code==="ER_DUP_ENTRY"?409:500).json({error:error.code==="ER_DUP_ENTRY"?"A sample plan already exists for this NPD request and style.":"Could not save sample plan."});}
 finally{conn.release();}
}
router.post("/",(req,res)=>persist(req,res,false));
router.put("/:id",(req,res)=>persist(req,res,true));

router.patch("/activities/:activityId/status",async(req,res)=>{
 try{
  if(!statuses.includes(req.body?.status))return res.status(400).json({error:`Status must be one of: ${statuses.join(", ")}.`});
  const [result]=await pool.execute("UPDATE sample_plan_activities SET status=? WHERE id=?",[req.body.status,req.params.activityId]);
  if(!result.affectedRows)return res.status(404).json({error:"Activity not found."});
  res.json({id:Number(req.params.activityId),status:req.body.status});
 }catch(error){console.error(error);res.status(500).json({error:"Could not update activity status."});}
});

router.post("/:id/activities",async(req,res)=>{
 const a=req.body||{};
 if(!String(a.title||"").trim())return res.status(400).json({error:"Activity title is required."});
 try{
  const [result]=await pool.execute(
   `INSERT INTO sample_plan_activities (sample_plan_id,title,department,owner,start_date,due_date,lead_time_days,status,sort_order)
    SELECT ?,?,?,?,?,?,?,?, COALESCE(MAX(sort_order),0)+1 FROM sample_plan_activities WHERE sample_plan_id=?`,
   [req.params.id,String(a.title).trim(),a.department||"",a.owner||"",a.startDate||null,a.dueDate||null,leadOf(a),statuses.includes(a.status)?a.status:"Not Started",req.params.id]);
  res.status(201).json({id:result.insertId});
 }catch(error){console.error(error);res.status(500).json({error:"Could not add activity."});}
});

export default router;
