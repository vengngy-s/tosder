"use client";
import Link from "next/link";
import { db } from "@/lib/db";
import { Field, Form } from "./form";
import { PageHeader } from "./page-parts";
import { RequireUser, useSession } from "./session-provider";

export function ProfileEditor() {
  const { reload } = useSession();
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title="My Profile">People in your trips can see this. If you publish a trip, everyone can.</PageHeader>
          <p className="-mt-4 mb-6"><Link href={`/explore/traveller?id=${user.user_id}`} className="font-semibold text-link underline">See your public page</Link></p>
          <div className="max-w-xl rounded-2xl border border-line bg-card p-6 sm:p-8">
            <Form submit="Save profile" action={async (values) => {
              const { error } = await db.from("user_profiles")
                .update({ display_name: values.name.trim(), bio: values.bio.trim() || null })
                .eq("user_id", user.user_id).select("user_id").single();
              if (error) throw error;
              await reload();
              return "Profile saved.";
            }}>
              <Field label="Name" name="name" autoComplete="name" required maxLength={80} pattern=".*\S.*" title="Enter your name" defaultValue={user.display_name} />
              <Field label="About you" name="bio" rows={4} maxLength={500} hint="Up to 500 characters" defaultValue={user.bio ?? ""} />
            </Form>
          </div>
        </>
      )}
    </RequireUser>
  );
}
