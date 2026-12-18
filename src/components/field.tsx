import { useId, type ReactNode } from "react";

import { Label } from "@/lib/components/label";

/** A labelled control with its hint and error wired up for screen readers. */
export function Field({
	label,
	hint,
	error,
	className,
	children,
}: {
	label: string;
	hint?: ReactNode;
	error?: string;
	className?: string;
	children: (props: {
		id: string;
		"aria-invalid": boolean;
		"aria-describedby"?: string;
	}) => ReactNode;
}) {
	const id = useId();
	const note = error ?? hint;
	return (
		<div className={className}>
			<Label htmlFor={id} className="mb-2 flex">
				{label}
			</Label>
			{children({
				id,
				"aria-invalid": !!error,
				"aria-describedby": note ? `${id}-note` : undefined,
			})}
			{note && (
				<p
					id={`${id}-note`}
					role={error ? "alert" : undefined}
					className={
						error
							? "text-destructive mt-1.5 text-xs"
							: "text-muted-foreground mt-1.5 text-xs"
					}
				>
					{note}
				</p>
			)}
		</div>
	);
}
