import { sitePath } from "@/cheapseek/config";
import { Standalone } from "@/components/shell/standalone";
import { Button } from "@/lib/components/button";

export const metadata = { title: "Account deleted" };

/** Shown after someone deletes their account. It needs no session (see Providers). */
export default function GoodbyePage() {
	return (
		<Standalone
			title="Your account is deleted"
			text="Your API keys have stopped working. A confirmation is on its way to your email."
		>
			<Button asChild>
				<a href={sitePath()}>Go to the homepage</a>
			</Button>
		</Standalone>
	);
}
