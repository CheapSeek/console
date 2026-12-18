"use client";

import {
	Area,
	AreaChart,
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

import { dollars, integer, shortNumber } from "@/cheapseek/format";
import {
	axisLabel,
	cacheShare,
	periodLabel,
	tokens,
	type Grain,
	type Point,
} from "@/cheapseek/usage";

export type Measure = "costs" | "requests" | "tokens" | "cache";

const read: Record<Measure, (point: Point) => number> = {
	costs: (point) => point.spendMicroUsd,
	requests: (point) => point.requests,
	tokens,
	cache: cacheShare,
};
export const full: Record<Measure, (value: number) => string> = {
	costs: dollars,
	requests: integer,
	tokens: integer,
	cache: (value) => `${value.toFixed(1)}%`,
};
export const short: Record<Measure, (value: number) => string> = {
	costs: (micro) => `$${Number((micro / 1000000).toFixed(2))}`,
	requests: shortNumber,
	tokens: shortNumber,
	cache: (value) => `${value}%`,
};

const tokenParts = [
	{ key: "inputTokens", label: "Input", color: "var(--chart-1)" },
	{ key: "cachedInputTokens", label: "Cached input", color: "var(--chart-2)" },
	{ key: "outputTokens", label: "Output", color: "var(--foreground)" },
] as const;

export function Swatch({ color, label }: { color: string; label: string }) {
	return (
		<span className="inline-flex items-center gap-1.5">
			<span
				className="inline-block size-2.5 rounded-[2px]"
				style={{ backgroundColor: color }}
			/>
			{label}
		</span>
	);
}

interface ChartPoint {
	index: number;
	current?: Point;
	before?: Point;
}

function ChartTooltip({
	active,
	payload,
	measure,
	grain,
}: {
	active?: boolean;
	payload?: { payload: ChartPoint }[];
	measure: Measure;
	grain: Grain;
}) {
	const row = payload?.[0]?.payload;
	if (!active || !row) return null;
	const entries = [
		{ point: row.current, color: "var(--chart-1)" },
		{ point: row.before, color: "var(--chart-2)" },
	];
	return (
		<div className="bg-popover text-popover-foreground min-w-48 space-y-2 rounded-lg border p-3 text-xs shadow-md">
			{entries.map(
				({ point, color }) =>
					point && (
						<div key={color} className="space-y-1">
							<div className="flex items-center justify-between gap-6">
								<span className="text-muted-foreground flex items-center gap-1.5">
									<span
										className="size-2 rounded-full"
										style={{ backgroundColor: color }}
									/>
									{periodLabel(point.t, grain)}
								</span>
								<span className="font-medium tabular-nums">
									{full[measure](read[measure](point))}
								</span>
							</div>
							{measure === "tokens" &&
								tokenParts.map((part) => (
									<div
										key={part.key}
										className="text-muted-foreground flex justify-between gap-6 pl-3.5"
									>
										<span>{part.label}</span>
										<span className="tabular-nums">{integer(point[part.key])}</span>
									</div>
								))}
						</div>
					),
			)}
		</div>
	);
}

export const axis = {
	stroke: "var(--muted-foreground)",
	fontSize: "0.6875rem",
	tickLine: false,
	axisLine: false,
} as const;

/** Bars, or a line for the cache share, with the period before beside them when known. */
export function UsageChart({
	points,
	before,
	measure,
	grain,
	label,
	height = "h-80",
	legend = true,
}: {
	points: Point[];
	before?: Point[] | null;
	measure: Measure;
	grain: Grain;
	label: string;
	/** A Tailwind height, so the chart scales with the rest of the page. */
	height?: string;
	/** Off when the colours are already named beside the chart. */
	legend?: boolean;
}) {
	const size = Math.max(points.length, before?.length ?? 0);
	// Both periods end at the right edge, so the latest days line up.
	const data: ChartPoint[] = Array.from({ length: size }, (_, index) => ({
		index,
		current: points[index - size + points.length],
		before: before?.[index - size + before.length],
	}));
	const shared = {
		data,
		margin: { top: 8, right: 18, left: 0, bottom: 0 },
		accessibilityLayer: true,
	};
	// An array, because recharts looks for its parts by type and misses them inside a fragment.
	const frame = [
			<CartesianGrid key="grid" vertical={false} stroke="var(--border)" />,
			<XAxis
				key="x"
				{...axis}
				dataKey="index"
				minTickGap={24}
				tickFormatter={(index: number) => {
					const point = data[index]?.current;
					return point ? axisLabel(point.t, grain) : "";
				}}
			/>,
			<YAxis
				key="y"
				{...axis}
				width={52}
				domain={measure === "cache" ? [0, 100] : undefined}
				allowDecimals={measure !== "requests"}
				tickFormatter={short[measure]}
			/>,
			<Tooltip
				key="tip"
				content={<ChartTooltip measure={measure} grain={grain} />}
				cursor={
					measure === "cache"
						? { stroke: "var(--muted-foreground)" }
						: { fill: "var(--foreground)", fillOpacity: 0.06 }
				}
			/>,
	];
	const value = (period: "current" | "before") => (row: ChartPoint) => {
		const point = row[period];
		return point && read[measure](point);
	};
	return (
		<figure>
			<figcaption
				className={
					legend
						? "text-muted-foreground mb-3 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-2 text-xs"
						: "sr-only"
				}
			>
				<span className="sr-only">{label}</span>
				{measure === "tokens"
					? tokenParts.map((part) => (
							<Swatch key={part.key} label={part.label} color={part.color} />
						))
					: before && (
							<>
								<Swatch color="var(--chart-1)" label="This period" />
								<Swatch color="var(--chart-2)" label="Period before" />
							</>
						)}
			</figcaption>
			<div className={`font-mono ${height}`}>
				<ResponsiveContainer width="100%" height="100%">
					{measure === "cache" ? (
						<LineChart {...shared}>
							{frame}
							<Line
								dataKey={value("current")}
								stroke="var(--chart-1)"
								strokeWidth={2}
								dot={false}
								isAnimationActive={false}
							/>
						</LineChart>
					) : (
						<BarChart {...shared} barCategoryGap="18%" barGap={2}>
							{frame}
							{measure === "tokens"
								? tokenParts.map((part, index) => (
										<Bar
											key={part.key}
											dataKey={(row: ChartPoint) => row.current?.[part.key]}
											stackId="tokens"
											fill={part.color}
											stroke="var(--card)"
											strokeWidth={1}
											radius={index === 2 ? [3, 3, 0, 0] : undefined}
											maxBarSize={44}
											isAnimationActive={false}
										/>
									))
								: (["before", "current"] as const).map(
										(period) =>
											(period === "current" || before) && (
												<Bar
													key={period}
													dataKey={value(period)}
													fill={
														period === "current" ? "var(--chart-1)" : "var(--chart-2)"
													}
													radius={[3, 3, 0, 0]}
													maxBarSize={44}
													isAnimationActive={false}
												/>
											),
									)}
						</BarChart>
					)}
				</ResponsiveContainer>
			</div>
		</figure>
	);
}

export function Sparkline({ trend }: { trend: number[] }) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<AreaChart
				data={trend.map((value, index) => ({ index, value }))}
				margin={{ top: 2, right: 0, left: 0, bottom: 0 }}
				accessibilityLayer={false}
			>
				<Area
					type="monotone"
					dataKey="value"
					stroke="var(--chart-1)"
					strokeWidth={1.5}
					fill="var(--chart-1)"
					fillOpacity={0.1}
					isAnimationActive={false}
					dot={false}
				/>
			</AreaChart>
		</ResponsiveContainer>
	);
}
