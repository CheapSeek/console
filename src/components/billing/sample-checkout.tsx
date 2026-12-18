"use client";

import { useState } from "react";

import { rememberCheckout } from "@/cheapseek/checkout";
import { consolePath } from "@/cheapseek/config";
import { useApi, useSession } from "@/cheapseek/context";
import { BusyButton, FormError, PageHeader } from "@/components/common";
import { Button } from "@/lib/components/button";

/** Stands in for the payment page while the console runs on sample data. */
export function SampleCheckout({
	kind,
	id,
	accountId,
}: {
	kind: string;
	id: string;
	accountId: string;
}) {
	const api = useApi();
	const { scenario } = useSession();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const portal = kind === "portal";
	async function complete(paid: boolean) {
		if (busy) return;
		setBusy(true);
		setError(null);
		try {
			await api.completeSampleCheckout(kind, id, paid);
			if (kind === "membership" && !paid) rememberCheckout(accountId, null);
			location.replace(`${consolePath("/billing/")}?demo=${scenario}`);
		} catch (cause) {
			setError(cause);
			setBusy(false);
		}
	}
	return (
		<div className="space-y-6 p-4 pt-6 md:p-8">
			<PageHeader
				title={portal ? "Sample billing portal" : "Sample checkout"}
				description={
					portal
						? "The payment provider’s own page opens here, with invoices and renewal settings."
						: "The payment provider’s own page opens here. This is a sample, so nothing is charged."
				}
			/>
			{error !== null && <FormError error={error} />}
			<div className="flex flex-wrap gap-2">
				{!portal && (
					<BusyButton busy={busy} onClick={() => void complete(true)}>
						Confirm sample payment
					</BusyButton>
				)}
				<Button
					variant="outline"
					disabled={busy}
					onClick={() => void complete(false)}
				>
					{portal ? "Return to billing" : "Cancel"}
				</Button>
			</div>
		</div>
	);
}
