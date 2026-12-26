// CI only: asks Clerk for a temporary development app, so sign-in can be
// tested without anyone's real keys. Writes the keys to the GitHub job's env.
import { appendFileSync } from "node:fs";
import { createClerkClient } from "@clerk/backend";

const app = await createClerkClient({}).__experimental_accountlessApplications.createAccountlessApplication();
const publishable = app.publishableKey;
const secret = app.secretKey;
if (!publishable || !secret) throw new Error("Clerk did not return temporary keys.");
console.log(`::add-mask::${secret}`);
appendFileSync(process.env.GITHUB_ENV,
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=${publishable}\nCLERK_PUBLISHABLE_KEY=${publishable}\nCLERK_SECRET_KEY=${secret}\n`);
