import { useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { download } from "../api";
import { useI18n } from "../i18n";
import { ErrorBox, Field, Loading, Page, Risk, Stats, Table, useAction, useLoad } from "../ui";

const tooltip = { contentStyle: { background: "#141414", border: "1px solid #2a2a2a" } };

function Chart({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div className="card">
      <h2 className="mb-3 text-sm font-medium">{title}</h2>
      {/* Charts stay left-to-right so axes are not mirrored in Arabic and Hebrew. */}
      <div className="h-64" dir="ltr"><ResponsiveContainer>{children}</ResponsiveContainer></div>
    </div>
  );
}

function Overview({ data }: { data: any }) {
  const { t } = useI18n();
  const funnel = (["sent", "opened", "clicked", "submitted", "reported"] as const).map((k) => ({ stage: t(k), value: data.totals[k] }));
  const trend = data.campaigns.map((c: any) => ({ name: c.name, rate: c.sent ? Math.round((c.clicked / c.sent) * 100) : 0 }));
  const grouped = (rows: any[], key: string, title: string) => (
    <Chart title={title}>
      <BarChart data={rows}>
        <CartesianGrid stroke="#2a2a2a" vertical={false} />
        <XAxis dataKey={key} stroke="#888" fontSize={11} />
        <YAxis allowDecimals={false} stroke="#888" fontSize={11} />
        <Tooltip {...tooltip} />
        <Legend />
        <Bar dataKey="sent" name={t("sent")} fill="#6b7280" />
        <Bar dataKey="clicked" name={t("clicked")} fill="#ffde5a" />
        <Bar dataKey="submitted" name={t("submitted")} fill="#e5484d" />
      </BarChart>
    </Chart>
  );
  return (
    <>
      <div className="flex items-center gap-2 text-sm">{t("risk")}: <Risk risk={data.totals.risk} level={data.totals.level} /></div>
      <Stats totals={data.totals} />
      {!!data.limits?.truncated?.length && <p role="status" className="card text-sm text-gold">{t('reportLimited')}</p>}
      {data.delivery && <div className="card flex flex-wrap gap-6 text-sm"><span>{t('deliveredServer')}: {data.delivery.delivered}</span><span>{t('bouncedMail')}: {data.delivery.bounced}</span><span>{t('needsReview')}: {data.delivery.needs_review}</span></div>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Chart title={t("funnel")}>
          <BarChart data={funnel}>
            <CartesianGrid stroke="#2a2a2a" vertical={false} />
            <XAxis dataKey="stage" stroke="#888" fontSize={11} />
            <YAxis allowDecimals={false} stroke="#888" fontSize={11} />
            <Tooltip {...tooltip} />
            <Bar dataKey="value" name={t("employees")} fill="#a180f3" />
          </BarChart>
        </Chart>
        <Chart title={t("trend")}>
          <LineChart data={trend}>
            <CartesianGrid stroke="#2a2a2a" vertical={false} />
            <XAxis dataKey="name" stroke="#888" fontSize={11} />
            <YAxis domain={[0, 100]} stroke="#888" fontSize={11} />
            <Tooltip {...tooltip} />
            <Line dataKey="rate" name="%" stroke="#ffde5a" strokeWidth={2} />
          </LineChart>
        </Chart>
        {grouped(data.departments, "department", t("byDepartment"))}
        {grouped(data.templates, "name", t("byTemplate"))}
      </div>
      {data.timeline.length > 1 && (
        <Chart title={t("overTime")}>
          <AreaChart data={data.timeline.map((d: any) => ({ day: d.day, clicked: d.clicked, submitted: d.submitted, reported: d.reported }))}>
            <CartesianGrid stroke="#2a2a2a" vertical={false} />
            <XAxis dataKey="day" stroke="#888" fontSize={11} />
            <YAxis allowDecimals={false} stroke="#888" fontSize={11} />
            <Tooltip {...tooltip} />
            <Legend />
            <Area type="monotone" dataKey="clicked" name={t("clicked")} stroke="#ffde5a" fill="#ffde5a33" />
            <Area type="monotone" dataKey="submitted" name={t("submitted")} stroke="#e5484d" fill="#e5484d33" />
            <Area type="monotone" dataKey="reported" name={t("reported")} stroke="#30a46c" fill="#30a46c33" />
          </AreaChart>
        </Chart>
      )}
      <h2 className="text-sm font-medium">{t("riskyUsers")}</h2>
      <Table head={[t("name"), t("department"), t("clicked"), t("submitted"), t("risk")]}>
        {data.risky.map((e: any) => (
          <tr key={e.id}><td>{e.name}</td><td>{e.department}</td><td>{e.clicked}</td><td>{e.submitted}</td><td><Risk risk={e.risk} level={e.level} /></td></tr>
        ))}
        {!data.risky.length && <tr><td colSpan={5}>{t("empty")}</td></tr>}
      </Table>
      <div className="card space-y-1">
        <h2 className="text-sm font-medium">{t("improvementTitle")}</h2>
        <p className="text-xs text-white/40">{t("improvementHint")}</p>
      </div>
      {!data.improvement.mostImproved.length && !data.improvement.worsening.length ? (
        <p className="text-sm text-white/40">{t("noImprovementData")}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-medium text-ok">{t("mostImproved")}</h3>
            <Table head={[t("name"), t("earlyRate"), t("lateRate")]}>
              {data.improvement.mostImproved.map((e: any) => (
                <tr key={e.id}><td>{e.name}<div className="text-xs text-white/40">{e.department}</div></td><td>{e.earlyRate}%</td><td className="text-ok">{e.lateRate}%</td></tr>
              ))}
              {!data.improvement.mostImproved.length && <tr><td colSpan={3}>{t("empty")}</td></tr>}
            </Table>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-medium text-bad">{t("needsAttention")}</h3>
            <Table head={[t("name"), t("earlyRate"), t("lateRate")]}>
              {data.improvement.worsening.map((e: any) => (
                <tr key={e.id}><td>{e.name}<div className="text-xs text-white/40">{e.department}</div></td><td>{e.earlyRate}%</td><td className="text-bad">{e.lateRate}%</td></tr>
              ))}
              {!data.improvement.worsening.length && <tr><td colSpan={3}>{t("empty")}</td></tr>}
            </Table>
          </div>
        </div>
      )}
    </>
  );
}

export function Dashboard() {
  const { t } = useI18n();
  const { data, error } = useLoad("/reports", 10_000);
  return (
    <Page title={t("dashboard")} actions={<Link className="btn" to="/campaigns">{t("campaigns")}</Link>}>
      {data ? <Overview data={data} /> : <Loading error={error} />}
    </Page>
  );
}

export function Reports() {
  const { t } = useI18n();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const queryString = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const { data, error } = useLoad(`/reports?${queryString}`);
  const campaigns = useLoad("/campaigns").data ?? [];
  const employees: any[] = useLoad("/employees").data ?? [];
  const exporting = useAction();
  const departments = [...new Set(employees.map((e) => e.department))];

  const select = (key: string, label: string, options: [string, string][]) => (
    <Field label={label}>
      <select className="input" value={filters[key] ?? ""} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}>
        <option value="">{t("all")}</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Field>
  );

  return (
    <Page
      title={t("reports")}
      actions={<>
        <button className="btn" disabled={exporting.busy} onClick={() => exporting.run(() => download(`/reports/export.csv?${queryString}`, "phishguard-report.csv"))}>{t("exportCsv")}</button>
        <button className="btn" onClick={() => window.print()}>{t("exportPdf")}</button>
      </>}
    >
      <div className="card grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {select("campaign", t("campaigns"), campaigns.map((c: any) => [String(c.id), c.name]))}
        {select("department", t("department"), departments.map((d) => [d, d]))}
        {select("employee", t("employee"), employees.map((e) => [String(e.id), e.name]))}
        {(["from", "to"] as const).map((key) => (
          <Field key={key} label={t(key)}><input type="date" className="input" value={filters[key] ?? ""} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} /></Field>
        ))}
      </div>
      <ErrorBox error={exporting.error} />
      {data ? <Overview data={data} /> : <Loading error={error} />}
    </Page>
  );
}
