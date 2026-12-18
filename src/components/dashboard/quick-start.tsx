"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { snippets } from "@/cheapseek/snippets";
import { Segmented, useCopy } from "@/components/common";
import { Button } from "@/lib/components/button";

/** A first request in three languages. */
export function QuickStart() {
	const [active, setActive] = useState<(typeof snippets)[number]["id"]>("curl");
	const { state, copy } = useCopy();
	const { code } = snippets.find((snippet) => snippet.id === active)!;
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Segmented
					label="Language"
					value={active}
					options={snippets.map(({ id, label }) => ({ value: id, label }))}
					onChange={setActive}
				/>
				<Button variant="outline" size="sm" onClick={() => void copy(code)}>
					{state === "copied" ? <Check /> : <Copy />}
					<span aria-live="polite">
						{state === "copied"
							? "Copied"
							: state === "failed"
								? "Select and copy it yourself"
								: "Copy code"}
					</span>
				</Button>
			</div>
			<pre
				tabIndex={0}
				aria-label="Example request"
				className="bg-muted/40 overflow-x-auto rounded-md border p-4 text-xs leading-relaxed"
			>
				{code}
			</pre>
			<p className="text-muted-foreground text-sm">
				Put your key in <code>CHEAPSEEK_API_KEY</code> first. Any OpenAI library
				works once you change its base URL.
			</p>
		</div>
	);
}
