"use client";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from "recharts";
import type { DashboardData } from "@/server/queries/dashboard";
import { ChartCard } from "./chart-card";
import { FAILURE, INK, SERIES, SUCCESS } from "./palette";

const axisProps = { stroke: INK.axis, tick: { fill: INK.secondary, fontSize: 11 }, tickLine: false } as const;
const tooltipStyle = { contentStyle: { borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }, labelStyle: { color: INK.primary, fontWeight: 600 } };
const legendProps = { itemSorter: null, iconType: "circle" as const, iconSize: 8, wrapperStyle: { fontSize: 12, color: INK.secondary, paddingTop: 4 } };

export function CollectionChart({ daily }: { daily: DashboardData["daily"] }) {
  return (
    <ChartCard
      title="日別の物件取得状況"
      description="過去14日間の新規取得件数と変更を検知した物件数"
      table={{ columns: [{ key: "day", label: "日付" }, { key: "collected", label: "新規取得" }, { key: "changes", label: "変更検知" }], rows: daily }}
    >
      <div className="h-60">
        <ResponsiveContainer>
          <LineChart data={daily} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
            <CartesianGrid stroke={INK.grid} vertical={false} />
            <XAxis dataKey="day" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ stroke: INK.axis }} />
            <Legend {...legendProps} />
            <Line type="monotone" dataKey="collected" name="新規取得" stroke={SERIES[0]} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
            <Line type="monotone" dataKey="changes" name="変更検知" stroke={SERIES[1]} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function PublishingChart({ daily }: { daily: DashboardData["daily"] }) {
  return (
    <ChartCard
      title="日別の投稿状況"
      description="ジモティーへの投稿・掲載更新・掲載停止の件数"
      table={{ columns: [{ key: "day", label: "日付" }, { key: "published", label: "投稿" }, { key: "updated", label: "更新" }, { key: "deactivated", label: "停止" }], rows: daily }}
    >
      <div className="h-60">
        <ResponsiveContainer>
          <BarChart data={daily} margin={{ top: 8, right: 12, left: -18, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid stroke={INK.grid} vertical={false} />
            <XAxis dataKey="day" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
            <Legend {...legendProps} />
            <Bar dataKey="published" name="投稿" stackId="p" fill={SERIES[0]} stroke="#fff" strokeWidth={2} maxBarSize={24} />
            <Bar dataKey="updated" name="更新" stackId="p" fill={SERIES[1]} stroke="#fff" strokeWidth={2} maxBarSize={24} />
            <Bar dataKey="deactivated" name="停止" stackId="p" fill={SERIES[2]} stroke="#fff" strokeWidth={2} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function HorizontalBars({ data, title, description }: { data: { name: string; value: number }[]; title: string; description: string }) {
  const height = Math.max(120, data.length * 34 + 16);
  return (
    <ChartCard title={title} description={description} table={{ columns: [{ key: "name", label: "区分" }, { key: "value", label: "件数" }], rows: data }}>
      <div style={{ height }}>
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, left: 8, bottom: 0 }}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={72} {...axisProps} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(0,0,0,0.04)" }} formatter={(v) => [`${v}件`, "件数"]} />
            <Bar dataKey="value" name="件数" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={20}>
              <LabelList dataKey="value" position="right" style={{ fill: INK.primary, fontSize: 12 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function StatusChart({ data }: { data: DashboardData["statusDistribution"] }) {
  return <HorizontalBars data={data} title="募集状況の内訳" description="重複統合済みを除く全物件" />;
}

export function SourceChart({ data }: { data: DashboardData["sourceDistribution"] }) {
  return <HorizontalBars data={data} title="取得元の内訳" description="取得元プラットフォーム別の物件数" />;
}

export function AutomationChart({ daily }: { daily: DashboardData["daily"] }) {
  return (
    <ChartCard
      title="自動化の実行履歴"
      description="日別のジョブ実行結果（成功・失敗）"
      table={{ columns: [{ key: "day", label: "日付" }, { key: "jobsOk", label: "成功" }, { key: "jobsFailed", label: "失敗" }], rows: daily }}
    >
      <div className="h-60">
        <ResponsiveContainer>
          <BarChart data={daily} margin={{ top: 8, right: 12, left: -18, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid stroke={INK.grid} vertical={false} />
            <XAxis dataKey="day" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
            <Legend {...legendProps} />
            <Bar dataKey="jobsOk" name="成功" stackId="j" fill={SUCCESS} stroke="#fff" strokeWidth={2} maxBarSize={24} />
            <Bar dataKey="jobsFailed" name="失敗" stackId="j" fill={FAILURE} stroke="#fff" strokeWidth={2} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
