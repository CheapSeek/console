import { ConsoleLink, PageHeader } from "@/components/common";
import { Button } from "@/lib/components/button";

export default function NotFound() {
	return (
		<div className="space-y-4 p-4 pt-6 md:p-8">
			<PageHeader title="Page not found" />
			<Button asChild variant="outline">
				<ConsoleLink href="/">Back to the dashboard</ConsoleLink>
			</Button>
		</div>
	);
}
