"use client";

import { useQuery } from "@tanstack/react-query";
import { Image, SearchIcon, Type, Video } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import type { Model } from "@/cheapseek/api";
import { apiBase } from "@/cheapseek/config";
import { meOptions, modelsOptions, useAccount, useApi } from "@/cheapseek/context";
import { integer, tokenRate } from "@/cheapseek/format";
import {
	className as classLabel,
	concurrencyFor,
	concurrencyRises,
	sectionName,
	type PriceClass,
} from "@/cheapseek/plans";
import {
	ConsoleLink,
	CopyButton,
	EmptyState,
	ErrorState,
	Facts,
	Loading,
	ModelMark,
	Notice,
	PageHeader,
	Segmented,
} from "@/components/common";
import { CopyValue } from "@/components/connect";
import { Badge } from "@/lib/components/badge";
import { Input } from "@/lib/components/input";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/lib/components/sheet";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";
import { cn, formatContextSize } from "@/lib/utils";

// Everything shown here comes from GET /public/models (built from plans.json) and plans.json itself,
// the same sources as the website's /models table and model pages.

const fields = [
	["Input", "inputNanoUsdPerToken"],
	["Cached input", "cachedInputNanoUsdPerToken"],
	["Output", "outputNanoUsdPerToken"],
] as const;
type Modality = Model["inputModalities"] extends (infer M)[] | undefined ? M : never;
const modalities: Record<Modality, { label: string; icon: typeof Type }> = {
	text: { label: "Text", icon: Type },
	image: { label: "Image", icon: Image },
	video: { label: "Video", icon: Video },
};
const none = <span className="text-muted-foreground">—</span>;
const tokens = (count?: number | null) => (count ? `${integer(count)} tokens` : none);
const short = (count?: number | null) => (count ? formatContextSize(count) : none);
const speed = (value?: number | null) => (value ? `${integer(value)} tok/s` : none);
const precision = (value?: string | null) => (value ? value.toUpperCase() : none);
const inputWords = (model: Model) =>
	model.inputModalities?.length
		? model.inputModalities.map((mode) => modalities[mode].label).join(", ")
		: none;
const price = (model: Model, priceClass: PriceClass, field: (typeof fields)[number][1]) => {
	const prices = model.prices[priceClass];
	return prices ? tokenRate(prices[field]) : none;
};

function Inputs({ model }: { model: Model }) {
	if (!model.inputModalities?.length) return none;
	return (
		<span className="inline-flex items-center gap-1.5">
			{model.inputModalities.map((mode) => {
				const { label, icon: Icon } = modalities[mode];
				return (
					<span key={mode} title={label} className="text-muted-foreground inline-flex">
						<Icon className="size-4" aria-hidden />
						<span className="sr-only">{label}</span>
					</span>
				);
			})}
		</span>
	);
}

function Name({ model, onOpen }: { model: Model; onOpen: () => void }) {
	return (
		<button
			type="button"
			onClick={onOpen}
			className="flex cursor-pointer items-center gap-2 text-left font-medium hover:underline"
		>
			<ModelMark id={model.id} />
			{model.displayName}
			{model.status === "coming_soon" && (
				<Badge variant="outline" className="text-muted-foreground">
					Opening soon
				</Badge>
			)}
		</button>
	);
}

function Details({ model, shownClasses, own }: { model: Model; shownClasses: PriceClass[]; own: PriceClass }) {
	return (
		<div className="space-y-6 overflow-y-auto px-4 pb-6">
			{model.status === "coming_soon" && (
				<Notice title="This model opens soon">Requests to it are refused until then.</Notice>
			)}
			<Facts
				rows={[
					model.section === "cyber" && ["Section", sectionName.cyber],
					["Context", tokens(model.contextTokens)],
					["Max output", tokens(model.maxOutputTokens)],
					["Speed", speed(model.speedTokensPerSecond)],
					!!model.quantization && ["Precision", precision(model.quantization)],
					["Inputs", inputWords(model)],
					["Requests at the same time", `${concurrencyFor(own)} on ${classLabel(own)}`],
					["Works with", "OpenAI and Anthropic formats"],
				]}
			/>
			<section className="space-y-2">
				<h3 className="text-sm font-medium">Price per 1M tokens</h3>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>
								<span className="sr-only">Token type</span>
							</TableHead>
							{shownClasses.map((priceClass) => (
								<TableHead key={priceClass} className="text-right">
									{classLabel(priceClass)}
								</TableHead>
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{fields.map(([label, field]) => (
							<TableRow key={field}>
								<TableCell>{label}</TableCell>
								{shownClasses.map((priceClass) => (
									<TableCell key={priceClass} className="text-right tabular-nums">
										{price(model, priceClass, field)}
									</TableCell>
								))}
							</TableRow>
						))}
						<TableRow>
							<TableCell>At the same time</TableCell>
							{shownClasses.map((priceClass) => (
								<TableCell key={priceClass} className="text-right tabular-nums">
									{concurrencyFor(priceClass)}
								</TableCell>
							))}
						</TableRow>
					</TableBody>
				</Table>
				<p className="text-muted-foreground text-xs">
					Context, output limit, speed and inputs are as the model’s maker publishes them. Speed is not a
					guarantee.
				</p>
			</section>
			{model.disclosure && <p className="text-muted-foreground text-sm">{model.disclosure}</p>}
		</div>
	);
}

export function ModelsPage() {
	const api = useApi();
	const { teamId } = useAccount();
	const models = useQuery(modelsOptions(api));
	const me = useQuery(meOptions(api));
	const asked = useSearchParams().get("model");
	const [search, setSearch] = useState("");
	const [chosenClass, setChosenClass] = useState<PriceClass>();
	const [shown, setShown] = useState<{ model: Model; open: boolean }>();
	const own: PriceClass = me.data?.priceClass ?? "payg";
	const priceClass = chosenClass ?? own;
	// Reseller prices are shown to reseller accounts only.
	const shownClasses: PriceClass[] = own === "reseller" ? ["payg", "member", "reseller"] : ["payg", "member"];

	// The model search opens a model's details through the address.
	const list = models.data?.data;
	useEffect(() => {
		const model = list?.find((item) => item.id === asked);
		if (model) setShown({ model, open: true });
	}, [asked, list]);

	// The API says which models answer (status in GET /public/models).
	const soon = list?.filter((model) => model.status === "coming_soon").length ?? 0;
	const query = search.trim().toLowerCase();
	const found = list?.filter(
		(model) => !query || model.displayName.toLowerCase().includes(query) || model.id.includes(query),
	);
	const withPrecision = !!list?.some((model) => model.quantization);
	const open = (model: Model) => setShown({ model, open: true });
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				wide
				title="Models"
				description={`${soon ? `${list!.length - soon} models answer today and ${soon} more open soon. They work` : "Every model works"} with any of your API keys, in OpenAI and Anthropic formats. Prices are in USD per 1M tokens.`}
			>
				<span className="text-muted-foreground text-sm">Base URL</span>
				<CopyValue label="Base URL" value={apiBase} />
			</PageHeader>
			<div className="flex flex-wrap items-center gap-3">
				<div className="relative w-full sm:w-64">
					<SearchIcon className="text-muted-foreground absolute left-2.5 top-1/2 size-4 -translate-y-1/2" />
					<Input
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Model name or ID"
						aria-label="Search models"
						className="pl-8"
					/>
				</div>
				<Segmented<PriceClass>
					label="Prices for"
					value={priceClass}
					options={shownClasses.map((value) => ({ value, label: classLabel(value) }))}
					onChange={setChosenClass}
				/>
				<p className="text-muted-foreground text-sm">
					<span className="text-foreground tabular-nums">{concurrencyFor(priceClass)}</span> requests at
					the same time on {classLabel(priceClass)}, across all models
					{concurrencyRises && ", more as your top-ups grow"}.{" "}
					{!teamId && (
						<ConsoleLink href="/limits/" className="text-foreground underline underline-offset-4">
							Your limit
						</ConsoleLink>
					)}
				</p>
			</div>
			{models.isError ? (
				<ErrorState error={models.error} retry={() => void models.refetch()} />
			) : !found ? (
				<Loading label="Loading the models" rows={8} />
			) : !found.length ? (
				<EmptyState title="No model matches your search" />
			) : (
				(["standard", "cyber"] as const).map((section) => {
					const rows = found.filter((model) => model.section === section);
					return (
						!!rows.length && (
							<section key={section} className="space-y-3 pt-2">
								<h2
									className={
										section === "standard" ? "sr-only" : "font-display text-xl font-semibold"
									}
								>
									{sectionName[section]}
								</h2>
								<div className="bg-card overflow-x-auto rounded-xl border shadow-sm max-md:hidden">
									<Table className="min-w-[60rem] table-fixed">
										<TableHeader className="bg-muted/50">
											<TableRow className="hover:bg-transparent">
												<TableHead className="w-[26%] px-4" rowSpan={2}>
													Model
												</TableHead>
												<TableHead
													colSpan={withPrecision ? 5 : 4}
													className="text-muted-foreground h-8 px-4 text-center text-xs font-normal"
												>
													Specs
												</TableHead>
												<TableHead
													colSpan={3}
													className="text-muted-foreground h-8 border-l px-4 text-center text-xs font-normal"
												>
													Price per 1M tokens, {classLabel(priceClass)}
												</TableHead>
											</TableRow>
											<TableRow>
												<TableHead className="px-4">Inputs</TableHead>
												<TableHead className="px-4 text-right">Context</TableHead>
												<TableHead className="px-4 text-right">Max output</TableHead>
												<TableHead className="px-4 text-right">Speed</TableHead>
												{withPrecision && <TableHead className="px-4 text-right">Precision</TableHead>}
												{fields.map(([label], index) => (
													<TableHead
														key={label}
														className={cn("px-4 text-right", index === 0 && "border-l")}
													>
														{label}
													</TableHead>
												))}
											</TableRow>
										</TableHeader>
										<TableBody>
											{rows.map((model) => (
												<TableRow key={model.id}>
													<TableCell className="whitespace-normal p-4">
														<Name model={model} onOpen={() => open(model)} />
														<span className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
															<span className="break-all">{model.id}</span>
															<CopyButton value={model.id} label={`Copy ${model.id}`} />
														</span>
													</TableCell>
													<TableCell className="p-4">
														<Inputs model={model} />
													</TableCell>
													<TableCell className="p-4 text-right tabular-nums">
														{short(model.contextTokens)}
													</TableCell>
													<TableCell className="p-4 text-right tabular-nums">
														{short(model.maxOutputTokens)}
													</TableCell>
													<TableCell className="p-4 text-right tabular-nums">
														{speed(model.speedTokensPerSecond)}
													</TableCell>
													{withPrecision && (
														<TableCell className="p-4 text-right">
															{precision(model.quantization)}
														</TableCell>
													)}
													{fields.map(([label, field], index) => (
														<TableCell
															key={label}
															className={cn("p-4 text-right tabular-nums", index === 0 && "border-l")}
														>
															{price(model, priceClass, field)}
														</TableCell>
													))}
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
								<ul className="space-y-3 md:hidden">
									{rows.map((model) => (
										<li key={model.id} className="bg-card rounded-lg border p-4">
											<div className="flex items-start justify-between gap-3">
												<div className="min-w-0">
													<Name model={model} onOpen={() => open(model)} />
													<p className="text-muted-foreground mt-0.5 break-all text-xs">{model.id}</p>
												</div>
												<CopyButton
													value={model.id}
													label={`Copy ${model.id}`}
													className="-mr-2 -mt-2 size-10"
												/>
											</div>
											<dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
												{(
													[
														["Context", short(model.contextTokens)],
														["Max output", short(model.maxOutputTokens)],
														["Speed", speed(model.speedTokensPerSecond)],
														["Inputs", <Inputs key="inputs" model={model} />],
														...(model.quantization
															? [["Precision", precision(model.quantization)] as const]
															: []),
													] as const
												).map(([label, value]) => (
													<div key={label}>
														<dt className="text-muted-foreground font-sans text-xs">{label}</dt>
														<dd className="tabular-nums">{value}</dd>
													</div>
												))}
											</dl>
											<dl className="mt-3 grid grid-cols-3 gap-3 border-t pt-3 text-sm">
												{fields.map(([label, field]) => (
													<div key={label}>
														<dt className="text-muted-foreground font-sans text-xs">{label}</dt>
														<dd className="tabular-nums">{price(model, priceClass, field)}</dd>
													</div>
												))}
											</dl>
										</li>
									))}
								</ul>
							</section>
						)
					);
				})
			)}
			<Sheet
				open={shown?.open ?? false}
				onOpenChange={(open) => setShown((now) => now && { ...now, open })}
			>
				<SheetContent className="w-[min(30rem,100vw)] sm:max-w-none">
					{shown && (
						<>
							<SheetHeader>
								<SheetTitle className="font-display flex items-center gap-2 pr-8 text-xl">
									<ModelMark id={shown.model.id} className="size-5" />
									{shown.model.displayName}
								</SheetTitle>
								<SheetDescription className="flex items-center gap-1 font-mono">
									{shown.model.id}
									<CopyButton value={shown.model.id} label={`Copy ${shown.model.id}`} />
								</SheetDescription>
							</SheetHeader>
							<Details model={shown.model} shownClasses={shownClasses} own={own} />
						</>
					)}
				</SheetContent>
			</Sheet>
		</div>
	);
}
