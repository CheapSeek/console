"use client";

import {
	Bar,
	BarChart,
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";

import {
	read,
	type BreakdownMeasure,
	type ChartSeries,
} from "@/cheapseek/breakdown";
import { axisLabel, periodLabel, type Grain } from "@/cheapseek/usage";
import { axis, full, short, Swatch } from "@/components/usage/usage-charts";

export type ChartStyle = "bars" | "lines";

const colorOf = (id: string, index: number) =>
	id === "other" ? "var(--chart-2)" : `var(--series-${index + 1})`;

type Row = { t: string; values: number[] };

function BreakdownTooltip({
	active,
	payload,
	series,
	measure,
	grain,
}: {
	active?: boolean;
	payload?: { payload: Row }[];
	series: ChartSeries[];
	measure: BreakdownMeasure;
	grain: Grain;
}) {
	const row = payload?.[0]?.payload;
	if (!active || !row) return null;
	const all = row.values.reduce((sum, value) => sum + value, 0);
	return (
		<div className="bg-popover text-popover-foreground min-w-56 space-y-1 rounded-lg border p-3 text-xs shadow-md">
			<div className="flex justify-between gap-6 pb-1">
				<span className="text-muted-foreground">{periodLabel(row.t, grain)}</span>
				<span className="font-medium">{full[measure](all)}</span>
			</div>
			{series.map(
				({ id, label }, index) =>
					!!row.values[index] && (
						<div key={id} className="flex justify-between gap-6">
							<span className="text-muted-foreground">
								<Swatch color={colorOf(id, index)} label={label} />
							</span>
							<span>{full[measure](row.values[index])}</span>
						</div>
					),
			)}
		</div>
	);
}

/** Models or keys over time: stacked bars that add up to the total, or a line for each. */
export function BreakdownChart({
	series,
	measure,
	grain,
	style,
	label,
}: {
	series: ChartSeries[];
	measure: BreakdownMeasure;
	grain: Grain;
	style: ChartStyle;
	label: string;
}) {
	const rows: Row[] = (series[0]?.points ?? []).map(({ t }, index) => ({
		t,
		values: series.map(({ points }) => read[measure](points[index]!)),
	}));
	const shared = {
		data: rows,
		margin: { top: 8, right: 18, left: 0, bottom: 0 },
		accessibilityLayer: true,
	};
	// An array, because recharts looks for its parts by type and misses them inside a fragment.
	const frame = [
		<CartesianGrid key="grid" vertical={false} stroke="var(--border)" />,
		<XAxis
			key="x"
			{...axis}
			dataKey="t"
			minTickGap={24}
			tickFormatter={(t: string) => axisLabel(t, grain)}
		/>,
		<YAxis
			key="y"
			{...axis}
			width={52}
			allowDecimals={measure !== "requests"}
			tickFormatter={short[measure]}
		/>,
		<Tooltip
			key="tip"
			content={
				<BreakdownTooltip series={series} measure={measure} grain={grain} />
			}
			cursor={
				style === "lines"
					? { stroke: "var(--muted-foreground)" }
					: { fill: "var(--foreground)", fillOpacity: 0.06 }
			}
		/>,
	];
	return (
		<figure>
			<figcaption className="text-muted-foreground mb-3 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-2 text-xs">
				<span className="sr-only">{label}</span>
				{series.map((item, index) => (
					<Swatch
						key={item.id}
						color={colorOf(item.id, index)}
						label={item.label}
					/>
				))}
			</figcaption>
			<div className="h-75 font-mono">
				<ResponsiveContainer width="100%" height="100%">
					{style === "lines" ? (
						<LineChart {...shared}>
							{frame}
							{series.map(({ id }, index) => (
								<Line
									key={id}
									dataKey={(row: Row) => row.values[index]}
									stroke={colorOf(id, index)}
									strokeWidth={2}
									dot={false}
									isAnimationActive={false}
								/>
							))}
						</LineChart>
					) : (
						<BarChart {...shared} barCategoryGap="18%">
							{frame}
							{series.map(({ id }, index) => (
								<Bar
									key={id}
									dataKey={(row: Row) => row.values[index]}
									stackId="all"
									fill={colorOf(id, index)}
									stroke="var(--card)"
									strokeWidth={1}
									maxBarSize={44}
									isAnimationActive={false}
								/>
							))}
						</BarChart>
					)}
				</ResponsiveContainer>
			</div>
		</figure>
	);
}
