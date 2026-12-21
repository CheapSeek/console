"use client";

// CheapSeek's own team screens (TeamPass). Written for CheapSeek's Console API; nothing here comes
// from LLM Gateway's team or organisation code.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Plus, Users } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import type { InviteRole, SpendCap, Team, TeamMember } from "@/cheapseek/api";
import {
	invitesOptions,
	meOptions,
	membersOptions,
	useAccount,
	useApi,
	useOnSale,
} from "@/cheapseek/context";
import { supportEmail } from "@/cheapseek/config";
import { currency, date, dollars, toCents } from "@/cheapseek/format";
import { teamMaxSeats } from "@/cheapseek/plans";
import {
	BusyButton,
	EmptyState,
	ErrorState,
	Facts,
	FormError,
	Loading,
	Notice,
	PageHeader,
} from "@/components/common";
import { Field } from "@/components/field";
import { roleNames } from "@/components/shell/account-switcher";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/lib/components/alert-dialog";
import { Badge } from "@/lib/components/badge";
import { Button } from "@/lib/components/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/lib/components/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/lib/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/lib/components/dropdown-menu";
import { Input } from "@/lib/components/input";
import { Label } from "@/lib/components/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/lib/components/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/lib/components/table";
import { Switch } from "@/lib/components/switch";
import { toast } from "@/lib/components/use-toast";
import { cn } from "@/lib/utils";

const periods: Record<SpendCap["period"], string> = {
	day: "a day",
	month: "a month",
	total: "in total",
};

const yourRole: Record<Team["role"], string> = {
	owner: "Team · You own this team",
	admin: "Team · You are an admin",
	member: "Team · You are a member",
};

/** Seats in use, or that there are none yet (seats come with a TeamPass). */
export const seatText = (team: Team) =>
	team.seats ? `${team.membersUsed} of ${team.seats}` : "No seats yet";

const passActive = (team: Team) =>
	!!team.passActiveUntil && Date.parse(team.passActiveUntil) > Date.now();

/** What the person looking may do to one member, by the team's rules. */
function rights(viewer: Team["role"], member: TeamMember, self: boolean) {
	const owner = viewer === "owner";
	const manager = owner || viewer === "admin";
	const target = member.role;
	return {
		// Only the owner changes roles, and never their own.
		role: owner && target !== "owner",
		// Admins look after members; the owner looks after admins too.
		cap: manager && target !== "owner" && (owner || target === "member"),
		remove: !self && manager && target !== "owner" && (owner || target === "member"),
	};
}

const who = (member: Pick<TeamMember, "name" | "email">) => member.name || member.email;

/* ----------------------------------------------------------------------------------------------- */
/* Personal account: your teams, and a new one                                                    */
/* ----------------------------------------------------------------------------------------------- */

/** Teams come with TeamPass, so there is nothing to create until that is on sale. */
function TeamPassSoon() {
	return (
		<Card id="create">
			<CardHeader>
				<CardTitle>TeamPass Opens Soon</CardTitle>
				<CardDescription>
					One balance, keys and usage for your whole team. You’ll create a team and buy its seats here.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<Button disabled>Create a team</Button>
			</CardContent>
		</Card>
	);
}

function CreateTeam() {
	const api = useApi();
	const account = useAccount();
	const [name, setName] = useState("");
	const [checked, setChecked] = useState(false);
	const field = useRef<HTMLInputElement>(null);
	const trimmed = name.trim();
	const valid = trimmed.length >= 1 && trimmed.length <= 64;
	const create = useMutation({
		mutationFn: () => api.createTeam(trimmed),
		onSuccess: async (team) => {
			await account.refreshTeams();
			account.switchTo(team.id);
			toast({ title: `${team.name} created` });
		},
	});
	// The account menu's "Create a team" lands here.
	useEffect(() => {
		if (location.hash === "#create") field.current?.focus();
	}, []);
	function submit(event: FormEvent) {
		event.preventDefault();
		setChecked(true);
		if (!valid) field.current?.focus();
		else if (!create.isPending) create.mutate();
	}
	return (
		<Card id="create">
			<CardHeader>
				<CardTitle>Create a Team</CardTitle>
				<CardDescription>
					A team has its own keys, balance, usage and activity. You are its owner.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<form noValidate onSubmit={submit} className="space-y-4">
					<Field
						label="Team name"
						hint="People you invite see this name."
						error={checked && !valid ? "Enter a name of up to 64 characters." : undefined}
					>
						{(props) => (
							<div className="flex gap-2">
								<Input
									{...props}
									ref={field}
									value={name}
									maxLength={64}
									autoComplete="organization"
									placeholder="Northwind Labs"
									onChange={(event) => setName(event.target.value)}
								/>
								<BusyButton type="submit" busy={create.isPending}>
									<Plus />
									Create
								</BusyButton>
							</div>
						)}
					</Field>
					{create.isError && <FormError error={create.error} />}
					<p className="text-muted-foreground text-xs">
						Seats come with a TeamPass. Buying one here is coming soon.
					</p>
				</form>
			</CardContent>
		</Card>
	);
}

function TeamList() {
	const account = useAccount();
	const teamPass = useOnSale("teamPass");
	const api = useApi();
	const teams = useQuery({
		queryKey: ["teams"],
		queryFn: ({ signal }) => api.teams(signal),
	});
	return (
		<Card className="lg:col-span-2">
			<CardHeader>
				<CardTitle>Your Teams</CardTitle>
				<CardDescription>Open a team to see its keys, balance and members.</CardDescription>
			</CardHeader>
			<CardContent>
				{teams.isError ? (
					<ErrorState
						title="Couldn’t load your teams"
						error={teams.error}
						retry={() => void teams.refetch()}
					/>
				) : !teams.data ? (
					<Loading label="Loading your teams" rows={2} />
				) : !teams.data.data.length ? (
					<EmptyState title="You’re not in a team yet">
						{teamPass ? "Create one below, or open" : "Open"} an invite someone sent you.
					</EmptyState>
				) : (
					<ul className="divide-y">
						{teams.data.data.map((team) => (
							<li
								key={team.id}
								className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
							>
								<div className="min-w-0">
									<p className="truncate font-medium">{team.name}</p>
									<p className="text-muted-foreground text-xs">
										{roleNames[team.role]} ·{" "}
										{team.seats ? (
											<>
												<span className="font-mono">{seatText(team)}</span> seats used
											</>
										) : (
											seatText(team)
										)}
									</p>
								</div>
								<Button
									variant="outline"
									size="sm"
									onClick={() => account.switchTo(team.id)}
								>
									Open
								</Button>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}

/* ----------------------------------------------------------------------------------------------- */
/* A team                                                                                         */
/* ----------------------------------------------------------------------------------------------- */

export function PassCard({ team }: { team: Team }) {
	const active = passActive(team);
	return (
		<Card>
			<CardHeader>
				<CardTitle>TeamPass</CardTitle>
				<CardDescription>Seats for the people in this team</CardDescription>
				<CardAction>
					<Badge
						variant="outline"
						className={cn(
							active ? "border-positive/40 text-positive" : "border-warning/40 text-warning",
						)}
					>
						{active ? "Active" : "Inactive"}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-4">
				<Facts
					rows={[
						["Seats used", seatText(team)],
						["Open invites", String(team.openInvites)],
						!!team.passActiveUntil && [
							active ? "Active until" : "Ended",
							date(team.passActiveUntil),
						],
					]}
				/>
				{!active &&
					(team.stopUseWithoutPass ? (
						<Notice tone="warning" title="Team keys are stopped">
							This team is set to stop all use without a TeamPass. Renew the pass, or turn the
							setting below off to pay as you go.
						</Notice>
					) : (
						<Notice title={team.passActiveUntil ? "The TeamPass has ended" : "No TeamPass yet"}>
							Team keys still work at normal prices: pay as you go from the team balance, with no
							free credits.
						</Notice>
					))}
				<AfterPass team={team} />
				{team.role === "owner" && (
					// Kept for buying seats, adding or removing them and cancelling (TeamPass part 3).
					<div className="text-muted-foreground mt-auto rounded-lg border border-dashed p-4 text-sm">
						TeamPass opens soon. Buying, adding and removing seats, and cancelling, will be here.
						{teamMaxSeats !== null && (
							<>
								{" "}
								A team can have up to {teamMaxSeats} seats.
								{supportEmail && (
									<>
										{" "}
										For more,{" "}
										<a className="text-foreground underline underline-offset-4" href={`mailto:${supportEmail}`}>
											talk to us
										</a>
										.
									</>
								)}
							</>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	);
}

/** The team setting that stops all use when the TeamPass ends (off by default). */
function AfterPass({ team }: { team: Team }) {
	const api = useApi();
	const account = useAccount();
	const manager = team.role !== "member";
	const save = useMutation({
		mutationFn: (stop: boolean) => api.updateTeam(team.id, { stopUseWithoutPass: stop }),
		onSuccess: async (_, stop) => {
			await account.refreshTeams();
			toast({
				title: stop ? "Team keys will stop without a pass" : "Team keys will keep working",
			});
		},
	});
	// !! because an API from before this setting leaves the field out.
	const stop = save.isPending ? !!save.variables : !!team.stopUseWithoutPass;
	const text = stop
		? "Team keys stop working until the pass is renewed."
		: "Team keys keep working at normal prices: pay as you go from the team balance, with no free credits.";
	return (
		<div className="space-y-2 border-t pt-4">
			<div className="flex items-center justify-between gap-4">
				<Label htmlFor={`stop-${team.id}`} className="leading-normal">
					Stop all use when the pass ends
				</Label>
				{manager ? (
					<Switch
						id={`stop-${team.id}`}
						checked={stop}
						disabled={save.isPending}
						onCheckedChange={(next) => save.mutate(next)}
					/>
				) : (
					<span className="text-muted-foreground text-sm">{stop ? "On" : "Off"}</span>
				)}
			</div>
			<p className="text-muted-foreground text-sm">{text}</p>
			{save.isError && <FormError error={save.error} />}
		</div>
	);
}

function RenameDialog({ team, open, onClose }: { team: Team; open: boolean; onClose: () => void }) {
	const api = useApi();
	const account = useAccount();
	const [name, setName] = useState(team.name);
	const trimmed = name.trim();
	const valid = trimmed.length >= 1 && trimmed.length <= 64;
	const rename = useMutation({
		mutationFn: () => api.updateTeam(team.id, { name: trimmed }),
		onSuccess: async () => {
			await account.refreshTeams();
			toast({ title: "Team renamed" });
			onClose();
		},
	});
	return (
		<Dialog open={open} onOpenChange={(next) => !next && !rename.isPending && onClose()}>
			<DialogContent>
				<form
					noValidate
					onSubmit={(event) => {
						event.preventDefault();
						if (valid && !rename.isPending) rename.mutate();
					}}
					className="space-y-5"
				>
					<DialogHeader>
						<DialogTitle>Rename Team</DialogTitle>
						<DialogDescription>Everyone in the team sees the new name.</DialogDescription>
					</DialogHeader>
					<Field
						label="Team name"
						error={!valid ? "Enter a name of up to 64 characters." : undefined}
					>
						{(props) => (
							<Input
								{...props}
								value={name}
								maxLength={64}
								autoFocus
								onChange={(event) => setName(event.target.value)}
							/>
						)}
					</Field>
					{rename.isError && <FormError error={rename.error} />}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={rename.isPending}>
							Cancel
						</Button>
						<BusyButton type="submit" busy={rename.isPending} disabled={!valid || trimmed === team.name}>
							Save
						</BusyButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function CapDialog({
	team,
	member,
	onClose,
}: {
	team: Team;
	member: TeamMember;
	onClose: () => void;
}) {
	const api = useApi();
	const client = useQueryClient();
	const [amount, setAmount] = useState(
		member.spendCap ? String(member.spendCap.amountCents / 100) : "",
	);
	const [period, setPeriod] = useState<SpendCap["period"]>(member.spendCap?.period ?? "month");
	const [checked, setChecked] = useState(false);
	const cents = toCents(amount.trim());
	const valid = Number.isSafeInteger(cents) && cents >= 1;
	const save = useMutation({
		mutationFn: (spendCap: SpendCap | null) =>
			api.changeMember(team.id, member.userId, { spendCap }),
		onSuccess: (_, spendCap) => {
			void client.invalidateQueries({ queryKey: ["team-members", team.id] });
			toast({ title: spendCap ? "Spend cap saved" : "Spend cap removed" });
			onClose();
		},
	});
	return (
		<Dialog open onOpenChange={(next) => !next && !save.isPending && onClose()}>
			<DialogContent>
				<form
					noValidate
					onSubmit={(event) => {
						event.preventDefault();
						setChecked(true);
						if (valid && !save.isPending) save.mutate({ amountCents: cents, period });
					}}
					className="space-y-5"
				>
					<DialogHeader>
						<DialogTitle>Spend Cap for {who(member)}</DialogTitle>
						<DialogDescription>
							Their requests on team keys stop when they reach it, until it resets.
						</DialogDescription>
					</DialogHeader>
					<div className="grid gap-4 sm:grid-cols-2">
						<Field
							label="Amount (USD)"
							error={checked && !valid ? "Enter an amount in dollars, such as 50." : undefined}
						>
							{(props) => (
								<Input
									{...props}
									inputMode="decimal"
									autoComplete="off"
									autoFocus
									value={amount}
									onChange={(event) => setAmount(event.target.value)}
								/>
							)}
						</Field>
						<Field label="Resets">
							{(props) => (
								<Select value={period} onValueChange={(value) => setPeriod(value as SpendCap["period"])}>
									<SelectTrigger id={props.id} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="day">Every day (UTC)</SelectItem>
										<SelectItem value="month">Every month (UTC)</SelectItem>
										<SelectItem value="total">Never: a total cap</SelectItem>
									</SelectContent>
								</Select>
							)}
						</Field>
					</div>
					{member.monthSpendMicroUsd !== undefined && (
						<p className="text-muted-foreground text-xs">
							Spent this month:{" "}
							<span className="font-mono">{dollars(member.monthSpendMicroUsd)}</span>
						</p>
					)}
					{save.isError && <FormError error={save.error} />}
					<DialogFooter className="sm:justify-between">
						{member.spendCap ? (
							<Button
								type="button"
								variant="ghost"
								disabled={save.isPending}
								onClick={() => save.mutate(null)}
							>
								Remove cap
							</Button>
						) : (
							<span />
						)}
						<div className="flex gap-2">
							<Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
								Cancel
							</Button>
							<BusyButton type="submit" busy={save.isPending}>
								Save cap
							</BusyButton>
						</div>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Removing someone, or leaving the team yourself. Their team keys stop at once either way. */
function RemoveDialog({
	team,
	member,
	self,
	onClose,
}: {
	team: Team;
	member: TeamMember;
	self: boolean;
	onClose: () => void;
}) {
	const api = useApi();
	const client = useQueryClient();
	const account = useAccount();
	const remove = useMutation({
		mutationFn: () => api.removeMember(team.id, member.userId),
		onSuccess: async () => {
			if (self) {
				toast({ title: `You left ${team.name}` });
				account.switchTo(null);
				await account.refreshTeams();
				return;
			}
			void client.invalidateQueries({ queryKey: ["team-members", team.id] });
			void client.invalidateQueries({ queryKey: ["keys"] });
			await account.refreshTeams();
			toast({ title: `${who(member)} removed` });
			onClose();
		},
	});
	return (
		<AlertDialog open onOpenChange={(next) => !next && !remove.isPending && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{self ? `Leave ${team.name}?` : `Remove ${who(member)}?`}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{self
							? "Your team keys stop working at once, and you lose access to the team’s balance and activity."
							: "Their team keys stop working at once. Their seat becomes free for someone else."}
					</AlertDialogDescription>
				</AlertDialogHeader>
				{remove.isError && <FormError error={remove.error} />}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
					<BusyButton variant="destructive" busy={remove.isPending} onClick={() => remove.mutate()}>
						{self ? "Leave team" : "Remove"}
					</BusyButton>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

function RoleSelect({ team, member }: { team: Team; member: TeamMember }) {
	const api = useApi();
	const client = useQueryClient();
	const change = useMutation({
		mutationFn: (role: InviteRole) => api.changeMember(team.id, member.userId, { role }),
		onSuccess: (_, role) => {
			void client.invalidateQueries({ queryKey: ["team-members", team.id] });
			toast({ title: `${who(member)} is now ${role === "admin" ? "an admin" : "a member"}` });
		},
		onError: (error) =>
			toast({
				variant: "destructive",
				title: "Couldn’t change the role",
				description: error instanceof Error ? error.message : undefined,
			}),
	});
	return (
		<Select
			value={member.role}
			disabled={change.isPending}
			onValueChange={(value) => change.mutate(value as InviteRole)}
		>
			<SelectTrigger size="sm" aria-label={`Role of ${who(member)}`} className="w-28">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="admin">Admin</SelectItem>
				<SelectItem value="member">Member</SelectItem>
			</SelectContent>
		</Select>
	);
}

function CapText({ member }: { member: TeamMember }) {
	if (member.monthSpendMicroUsd === undefined) return null;
	return (
		<span className="text-xs">
			{member.spendCap ? (
				<span className="font-mono">
					{currency(member.spendCap.amountCents)} {periods[member.spendCap.period]}
				</span>
			) : (
				<span className="text-muted-foreground">No cap</span>
			)}
			<span className="text-muted-foreground block font-mono">
				{dollars(member.monthSpendMicroUsd)} this month
			</span>
		</span>
	);
}

function Members({ team, myId }: { team: Team; myId?: string }) {
	const api = useApi();
	const members = useQuery(membersOptions(api, team.id));
	const [capping, setCapping] = useState<TeamMember>();
	const [removing, setRemoving] = useState<TeamMember>();
	const manager = team.role !== "member";
	const rows = members.data?.data ?? [];

	const actions = (member: TeamMember) => {
		const self = member.userId === myId;
		const can = rights(team.role, member, self);
		const leave = self && member.role !== "owner";
		if (!can.cap && !can.remove && !leave) return null;
		return (
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant="ghost" size="icon" className="max-md:size-10" aria-label={`Actions for ${who(member)}`}>
						<MoreHorizontal />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					{can.cap && (
						<DropdownMenuItem onSelect={() => setCapping(member)}>
							{member.spendCap ? "Change spend cap" : "Set a spend cap"}
						</DropdownMenuItem>
					)}
					{can.cap && (can.remove || leave) && <DropdownMenuSeparator />}
					{(can.remove || leave) && (
						<DropdownMenuItem
							className="text-destructive focus:text-destructive"
							onSelect={() => setRemoving(member)}
						>
							{leave ? "Leave team" : "Remove from team"}
						</DropdownMenuItem>
					)}
				</DropdownMenuContent>
			</DropdownMenu>
		);
	};
	const role = (member: TeamMember) =>
		rights(team.role, member, member.userId === myId).role ? (
			<RoleSelect team={team} member={member} />
		) : (
			<Badge variant="outline">{roleNames[member.role]}</Badge>
		);
	const name = (member: TeamMember) => (
		<span className="block min-w-0">
			<span className="block truncate font-medium">
				{who(member)}
				{member.userId === myId && <span className="text-muted-foreground font-normal"> (you)</span>}
			</span>
			{member.name && (
				<span className="text-muted-foreground block truncate text-xs">{member.email}</span>
			)}
		</span>
	);

	return (
		<Card className="lg:col-span-2">
			<CardHeader>
				<CardTitle>Members</CardTitle>
				<CardDescription>
					{manager
						? "Everyone in the team. Removing someone stops their team keys at once."
						: "Everyone in the team"}
				</CardDescription>
			</CardHeader>
			<CardContent>
				{members.isError ? (
					<ErrorState
						title="Couldn’t load the members"
						error={members.error}
						retry={() => void members.refetch()}
					/>
				) : !members.data ? (
					<Loading label="Loading the members" />
				) : (
					<>
						<div className="hidden md:block">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Name</TableHead>
										<TableHead>Role</TableHead>
										{manager && <TableHead>Spend Cap</TableHead>}
										<TableHead>Joined</TableHead>
										<TableHead>
											<span className="sr-only">Actions</span>
										</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{rows.map((member) => (
										<TableRow key={member.userId}>
											<TableCell className="max-w-64">{name(member)}</TableCell>
											<TableCell>{role(member)}</TableCell>
											{manager && (
												<TableCell>
													<CapText member={member} />
												</TableCell>
											)}
											<TableCell className="font-mono">{date(member.createdAt)}</TableCell>
											<TableCell className="text-right">{actions(member)}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
						<ul className="space-y-3 md:hidden">
							{rows.map((member) => (
								<li key={member.userId} className="bg-card rounded-lg border p-4">
									<div className="flex items-start justify-between gap-3">
										{name(member)}
										<div className="-mr-2 -mt-2">{actions(member)}</div>
									</div>
									<div className="mt-3 flex flex-wrap items-end justify-between gap-3">
										{role(member)}
										{manager && <CapText member={member} />}
									</div>
								</li>
							))}
						</ul>
					</>
				)}
			</CardContent>
			{capping && <CapDialog team={team} member={capping} onClose={() => setCapping(undefined)} />}
			{removing && (
				<RemoveDialog
					team={team}
					member={removing}
					self={removing.userId === myId}
					onClose={() => setRemoving(undefined)}
				/>
			)}
		</Card>
	);
}

function Invites({ team }: { team: Team }) {
	const api = useApi();
	const client = useQueryClient();
	const account = useAccount();
	const invites = useQuery(invitesOptions(api, team.id));
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<InviteRole>("member");
	const [checked, setChecked] = useState(false);
	const field = useRef<HTMLInputElement>(null);
	const trimmed = email.trim();
	const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
	const full = team.membersUsed + team.openInvites >= team.seats;
	const refresh = () => {
		void client.invalidateQueries({ queryKey: ["team-invites", team.id] });
		void account.refreshTeams();
	};
	const send = useMutation({
		mutationFn: () => api.invite(team.id, trimmed, role),
		onSuccess: (invite) => {
			refresh();
			setEmail("");
			setChecked(false);
			toast({ title: `Invite sent to ${invite.email}` });
		},
	});
	const revoke = useMutation({
		mutationFn: (inviteId: string) => api.revokeInvite(team.id, inviteId),
		onSuccess: () => {
			refresh();
			toast({ title: "Invite revoked" });
		},
		onError: (error) =>
			toast({
				variant: "destructive",
				title: "Couldn’t revoke the invite",
				description: error instanceof Error ? error.message : undefined,
			}),
	});
	function submit(event: FormEvent) {
		event.preventDefault();
		setChecked(true);
		if (!valid) field.current?.focus();
		else if (!send.isPending) send.mutate();
	}
	const rows = invites.data?.data ?? [];

	return (
		<Card className="lg:col-span-2">
			<CardHeader>
				<CardTitle>Invites</CardTitle>
				<CardDescription>
					An invite is an email with a link. It lasts 7 days and works only for that email.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				<form noValidate onSubmit={submit} className="space-y-3">
					<div className="grid gap-3 md:grid-cols-[1fr_9rem_auto] md:items-end">
						<Field
							label="Email"
							error={checked && !valid ? "Enter an email address, such as name@company.com." : undefined}
						>
							{(props) => (
								<Input
									{...props}
									ref={field}
									type="email"
									autoComplete="off"
									placeholder="name@company.com"
									value={email}
									onChange={(event) => setEmail(event.target.value)}
								/>
							)}
						</Field>
						<Field label="Role">
							{(props) => (
								<Select value={role} onValueChange={(value) => setRole(value as InviteRole)}>
									<SelectTrigger id={props.id} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="member">Member</SelectItem>
										{/* Only the owner can make someone an admin. */}
										{team.role === "owner" && <SelectItem value="admin">Admin</SelectItem>}
									</SelectContent>
								</Select>
							)}
						</Field>
						<BusyButton type="submit" busy={send.isPending} disabled={full}>
							Send invite
						</BusyButton>
					</div>
					<p className="text-muted-foreground text-xs">
						Admins can invite and manage members. Members use the team’s keys and balance.
					</p>
					{full && (
						<Notice tone="info" title={team.seats ? "No free seats" : "No seats yet"}>
							{team.seats
								? "Every seat is taken or has an open invite. Revoke an invite or remove someone to free one."
								: "Seats come with a TeamPass. Once the team has one, you can invite people here."}
						</Notice>
					)}
					{send.isError && <FormError error={send.error} />}
				</form>
				{invites.isError ? (
					<ErrorState
						title="Couldn’t load the invites"
						error={invites.error}
						retry={() => void invites.refetch()}
					/>
				) : !invites.data ? (
					<Loading label="Loading the invites" rows={2} />
				) : !rows.length ? (
					<p className="text-muted-foreground border-t pt-4 text-sm">No open invites.</p>
				) : (
					<ul className="divide-y border-t">
						{rows.map((invite) => (
							<li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
								<div className="min-w-0">
									<p className="truncate font-medium">{invite.email}</p>
									<p className="text-muted-foreground text-xs">
										{roleNames[invite.role]} · expires{" "}
										<span className="font-mono">{date(invite.expiresAt)}</span> · sent by{" "}
										{who(invite.invitedBy)}
									</p>
								</div>
								<BusyButton
									variant="outline"
									size="sm"
									busy={revoke.isPending && revoke.variables === invite.id}
									disabled={revoke.isPending}
									onClick={() => revoke.mutate(invite.id)}
								>
									Revoke
								</BusyButton>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}

function TeamView({ team }: { team: Team }) {
	const api = useApi();
	const me = useQuery(meOptions(api));
	const members = useQuery(membersOptions(api, team.id));
	const [renaming, setRenaming] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const manager = team.role !== "member";
	const myId = me.data?.user.id;
	const mine = members.data?.data.find(
		(member) => member.userId === myId || member.email === me.data?.user.email,
	);
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title={team.name}
				description={yourRole[team.role]}
			>
				{manager && (
					<Button variant="outline" onClick={() => setRenaming(true)}>
						Rename
					</Button>
				)}
				{team.role !== "owner" && mine && (
					<Button variant="outline" onClick={() => setLeaving(true)}>
						Leave team
					</Button>
				)}
			</PageHeader>
			<div className="grid gap-4 lg:grid-cols-3">
				<Members team={team} myId={mine?.userId ?? myId} />
				<PassCard team={team} />
				{manager && <Invites team={team} />}
			</div>
			<RenameDialog key={String(renaming)} team={team} open={renaming} onClose={() => setRenaming(false)} />
			{leaving && mine && (
				<RemoveDialog team={team} member={mine} self onClose={() => setLeaving(false)} />
			)}
		</div>
	);
}

export function TeamPage() {
	const account = useAccount();
	const teamPass = useOnSale("teamPass");
	if (account.teamId && !account.team)
		return (
			<div className="p-4 pt-6 md:p-8">
				<Loading label="Loading the team" />
			</div>
		);
	if (account.team) return <TeamView team={account.team} />;
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader
				title="Teams"
				description="Share a balance and API keys with the people you work with."
			/>
			<div className="grid gap-4 lg:grid-cols-2">
				<TeamList />
				{teamPass === undefined ? null : teamPass ? <CreateTeam /> : <TeamPassSoon />}
			</div>
			<p className="text-muted-foreground flex items-center gap-2 text-xs">
				<Users className="size-3.5 shrink-0" aria-hidden="true" />
				Switch between your account and your teams from the menu at the top of the sidebar.
			</p>
		</div>
	);
}
