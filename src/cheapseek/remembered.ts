// Small things the console keeps in this browser between visits. Nothing here is a secret: an
// invite token only works for the email it was sent to, and only once.

const accountKey = "cheapseek-console:account";
const inviteKey = "cheapseek-console:invite";

function read(key: string) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string | null) {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		/* Private browsing: the choice lasts for this page only. */
	}
}

/** The team chosen last time, or null for the personal account. */
export const rememberedAccount = () => read(accountKey);
export const rememberAccount = (teamId: string | null) => write(accountKey, teamId);

/**
 * An invite link opened before signing in. The website's sign-in always returns to the console's
 * home, so the console picks the invite up again from here.
 */
export const pendingInvite = () => read(inviteKey);
export const holdInvite = (token: string | null) => write(inviteKey, token);
