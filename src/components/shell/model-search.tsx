"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { meOptions, modelsOptions, useApi } from "@/cheapseek/context";
import { tokenRate } from "@/cheapseek/format";
import { sectionName } from "@/cheapseek/plans";
import { ModelMark, useConsoleHref } from "@/components/common";
import { Button } from "@/lib/components/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/lib/components/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/lib/components/popover";

/** Finds a model by name or ID and opens it on the models page. */
export function ModelSearch() {
	const api = useApi();
	const models = useQuery(modelsOptions(api));
	const priceClass = useQuery(meOptions(api)).data?.priceClass ?? "payg";
	const router = useRouter();
	const toHref = useConsoleHref();
	const [open, setOpen] = useState(false);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				!(event.metaKey || event.ctrlKey) ||
				event.key.toLowerCase() !== "k" ||
				document.querySelector("[role=dialog], [role=alertdialog]")
			)
				return;
			event.preventDefault();
			setOpen(true);
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, []);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					className="text-muted-foreground w-full justify-start font-normal"
				>
					<Search />
					Search models
					<kbd className="border-border bg-muted ml-auto hidden rounded border px-1.5 font-mono text-xs lg:block">
						Ctrl K
					</kbd>
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-label="Search models"
				className="w-[min(26rem,calc(100vw-2rem))] p-0"
			>
				<Command>
					<CommandInput placeholder="Model name or ID" />
					<CommandList className="max-h-80">
						<CommandEmpty>
							{models.isPending
								? "Loading models…"
								: models.isError
									? "Couldn’t load the models."
									: "No model matches."}
						</CommandEmpty>
						{(["standard", "cyber"] as const).map((section) => {
							const rows = models.data?.data.filter(
								(model) => model.section === section,
							);
							return (
								!!rows?.length && (
									<CommandGroup key={section} heading={sectionName[section]}>
										{rows.map((model) => (
											<CommandItem
												key={model.id}
												value={`${model.displayName} ${model.id}`}
												onSelect={() => {
													setOpen(false);
													router.push(toHref(`/models/?model=${model.id}`));
												}}
											>
												<ModelMark id={model.id} />
												<span className="min-w-0 flex-1 truncate">
													{model.displayName}
												</span>
												<span className="text-muted-foreground text-xs tabular-nums">
													{model.status === "coming_soon"
														? "Opening soon"
														: model.prices[priceClass] ? `${tokenRate(model.prices[priceClass].inputNanoUsdPerToken)} in` : ""}
												</span>
											</CommandItem>
										))}
									</CommandGroup>
								)
							);
						})}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
