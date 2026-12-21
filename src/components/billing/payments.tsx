"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";

import { ConsoleError, type Product } from "@/cheapseek/api";
import { useOnSale } from "@/cheapseek/context";
import { paymentsClosed } from "@/cheapseek/errors";
import { pass } from "@/cheapseek/plans";
import { Notice } from "@/components/common";
import { Button } from "@/lib/components/button";

/**
 * The one message while payments are closed, on every page with a buy button. The API decides
 * (checkout in /console/me), so it goes away by itself when payments open.
 */
export function PaymentsNotice({ children }: { children?: ReactNode }) {
	const topUp = useOnSale("topUp");
	if (topUp !== false) return null;
	return (
		<Notice title="Payments open soon">
			{children ??
				`Top-ups and ${pass.name} can be bought here once they do. You can look around and create API keys now.`}
		</Notice>
	);
}

/** A button that starts a purchase: inactive until the API says the product can be bought. */
export function BuyButton({
	product,
	disabled,
	...props
}: ComponentProps<typeof Button> & { product: Product }) {
	const onSale = useOnSale(product);
	return <Button disabled={disabled || !onSale} {...props} />;
}

/** After a refused checkout: look again at what is on sale, and hold the button for as long as a
 *  429 asks (Retry-After, in seconds or as a date). */
export function useRefusal(error: unknown) {
	const client = useQueryClient();
	const [waiting, setWaiting] = useState(false);
	useEffect(() => {
		setWaiting(false);
		if (!(error instanceof ConsoleError)) return;
		if (paymentsClosed.has(error.code) || error.code === "reseller_signup_closed")
			void client.invalidateQueries({ queryKey: ["me"] });
		if (error.status !== 429 || !error.retryAfter) return;
		const ms = /^\d+$/.test(error.retryAfter)
			? Number(error.retryAfter) * 1000
			: Date.parse(error.retryAfter) - Date.now();
		if (!(ms > 0)) return;
		setWaiting(true);
		const timer = setTimeout(() => setWaiting(false), ms);
		return () => clearTimeout(timer);
	}, [client, error]);
	return waiting;
}
