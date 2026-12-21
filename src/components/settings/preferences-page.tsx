"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";

import type { Schema } from "@/cheapseek/api";
import {
	meOptions,
	profileOptions,
	useApi,
	useSession,
} from "@/cheapseek/context";
import { sourceDownload, sourceUrl } from "@/cheapseek/config";
import { date } from "@/cheapseek/format";
import {
	BusyButton,
	ErrorState,
	Facts,
	FormError,
	Loading,
	PageHeader,
} from "@/components/common";
import { Field } from "@/components/field";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import { Input } from "@/lib/components/input";
import { toast } from "@/lib/components/use-toast";

import { DeleteAccount } from "./delete-account";

const needed = {
	line1: "Enter the street address.",
	city: "Enter the city.",
	postalCode: "Enter the postal code.",
	country: "Enter the two-letter country code, such as IN.",
} as const;
type Problems = Partial<Record<string, string>>;

function BillingDetails({
	initial,
	disabled,
}: {
	initial: Schema["BillingProfile"];
	disabled: boolean;
}) {
	const api = useApi();
	const client = useQueryClient();
	const [problems, setProblems] = useState<Problems>({});
	const busy = useRef(false);
	const save = useMutation({
		mutationFn: (body: Schema["BillingProfile"]) => api.saveProfile(body),
		onSuccess: (data) => {
			client.setQueryData(["billing-profile"], data);
			toast({ title: "Billing details saved" });
		},
		onSettled: () => {
			busy.current = false;
		},
	});

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (disabled || busy.current) return;
		const element = event.currentTarget;
		const form = new FormData(element);
		const read = (name: string) => String(form.get(name) ?? "").trim();
		const address = {
			line1: read("line1"),
			line2: read("line2") || null,
			city: read("city"),
			region: read("region") || null,
			postalCode: read("postalCode"),
			country: read("country").toUpperCase(),
		};
		// An address is optional, but a started one has to be complete.
		const hasAddress = Object.values(address).some(Boolean);
		const found: Problems = {};
		if (hasAddress) {
			for (const name of ["line1", "city", "postalCode"] as const)
				if (!address[name]) found[name] = needed[name];
			if (!/^[A-Z]{2}$/.test(address.country)) found.country = needed.country;
		}
		setProblems(found);
		const [first] = Object.keys(found);
		if (first) {
			(element.elements.namedItem(first) as HTMLInputElement).focus();
			return;
		}
		busy.current = true;
		save.mutate({
			legalName: read("legalName") || null,
			company: read("company") || null,
			taxId: read("taxId") || null,
			address: hasAddress ? address : null,
		});
	}

	const { address } = initial;
	const fields = [
		["legalName", "Legal name", "name", initial.legalName],
		["company", "Company", "organization", initial.company],
		["taxId", "Tax ID", "off", initial.taxId],
		["line1", "Street address", "address-line1", address?.line1],
		["line2", "Address line 2", "address-line2", address?.line2],
		["city", "City", "address-level2", address?.city],
		["region", "State or region", "address-level1", address?.region],
		["postalCode", "Postal code", "postal-code", address?.postalCode],
		["country", "Country code", "country", address?.country],
	] as const;
	return (
		<form noValidate onSubmit={submit} className="space-y-5">
			<fieldset
				disabled={disabled || save.isPending}
				className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"
			>
				{fields.map(([name, label, autoComplete, value]) => (
					<Field key={name} label={label} error={problems[name]}>
						{(props) => (
							<Input
								{...props}
								name={name}
								autoComplete={autoComplete}
								defaultValue={value ?? ""}
								maxLength={name === "country" ? 2 : name === "taxId" ? 64 : 200}
								onChange={() =>
									problems[name] &&
									setProblems((now) => ({ ...now, [name]: undefined }))
								}
							/>
						)}
					</Field>
				))}
			</fieldset>
			{save.isError && <FormError error={save.error} />}
			<BusyButton type="submit" busy={save.isPending} disabled={disabled}>
				Save billing details
			</BusyButton>
		</form>
	);
}

export function PreferencesPage() {
	const api = useApi();
	const session = useSession();
	const me = useQuery(meOptions(api));
	const profile = useQuery(profileOptions(api));
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Preferences"
				description="Your profile, sign-in and billing details"
			/>
			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Profile</CardTitle>
					</CardHeader>
					<CardContent>
						{me.data ? (
							<Facts
								rows={[
									!!me.data.user.name && ["Name", me.data.user.name],
									["Email", me.data.user.email],
									["Joined", date(me.data.account.createdAt)],
								]}
							/>
						) : me.isError ? (
							<ErrorState error={me.error} retry={() => void me.refetch()} />
						) : (
							<Loading label="Loading your profile" />
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Sign-In and Security</CardTitle>
						<CardDescription>
							Change your name, email, password, two-step sign-in and active
							sessions
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Button variant="outline" onClick={session.manage}>
							Manage sign-in
						</Button>
					</CardContent>
				</Card>
			</div>
			<Card>
				<CardHeader>
					<CardTitle>Billing Details</CardTitle>
					<CardDescription>
						Passed to the payment provider for your invoices
					</CardDescription>
				</CardHeader>
				<CardContent>
					{profile.data ? (
						<BillingDetails
							initial={profile.data}
							disabled={me.data?.account.status !== "active"}
						/>
					) : profile.isError ? (
						<ErrorState
							error={profile.error}
							retry={() => void profile.refetch()}
						/>
					) : (
						<Loading label="Loading your billing details" rows={5} />
					)}
				</CardContent>
			</Card>
			<DeleteAccount />
			{/* The licence notice the AGPL asks for. It names the original work, which is
			    attribution, not branding. */}
			<Card>
				<CardHeader>
					<CardTitle>About This Console</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3 text-sm">
					{/* Exact licence wording; keep it as is. */}
					<p className="text-muted-foreground max-w-prose">
						Based on LLM Gateway, © 2025-present Polar Lights LLC. Modified by CheapSeek. Licensed
						under the{" "}
						<a
							href="https://www.gnu.org/licenses/agpl-3.0.html"
							target="_blank"
							rel="noopener noreferrer"
							className="text-foreground underline underline-offset-4"
						>
							GNU AGPL v3
						</a>
						, with no warranty.
					</p>
					<div className="flex flex-wrap gap-2">
						{sourceUrl && (
							<Button asChild variant="outline" size="sm">
								<a href={sourceUrl} target="_blank" rel="noopener noreferrer">
									Source code
								</a>
							</Button>
						)}
						<Button asChild variant="outline" size="sm">
							<a href={sourceDownload} download>
								{sourceUrl ? "Download this version" : "Source code"}
							</a>
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	);
}
