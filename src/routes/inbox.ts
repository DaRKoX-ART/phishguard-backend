import { Router } from "express";
import { auth } from "../auth.ts";
import { config } from "../config.ts";
import { one, query } from "../db.ts";
import { HttpError } from "../http.ts";
import { fillTemplate, fillText } from "../render.ts";

const router = Router();

/** The training mailbox. Employees see their own; admins may open any employee's for demonstrations. */
router.get("/inbox", auth("admin", "employee"), async (req, res) => {
  const user = res.locals.user;
  const employee = user.role === "employee"
    ? await one("SELECT * FROM employees WHERE email = $1", [user.email])
    : await one("SELECT * FROM employees WHERE id = $1", [Number(req.query.employee) || 0]);
  if (!employee) {
    if (user.role === "employee") return void res.json({ employee: null, messages: [] });
    throw new HttpError(404, "Employee not found");
  }
  const rows = await query(
    `SELECT r.token, r.sent_at, r.opened_at, r.clicked_at, r.reported_at, t.subject, t.sender_name, t.sender_email, t.body_html, t.language
       FROM recipients r JOIN templates t ON t.id = r.template_id
      WHERE r.employee_id = $1 AND r.sent_at IS NOT NULL ORDER BY r.sent_at DESC`,
    [employee.id],
  );
  const messages = rows.map(({ body_html, ...m }) => ({
    ...m,
    subject: fillText(m.subject, { name: employee.name, email: employee.email, department: employee.department, link: `${config.appUrl}/l/${m.token}` }),
    html: fillTemplate(body_html, { name: employee.name, email: employee.email, department: employee.department, link: `${config.appUrl}/l/${m.token}` }),
  }));
  res.json({ employee, messages });
});

export default router;
