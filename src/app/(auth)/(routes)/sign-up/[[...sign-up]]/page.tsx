import { SignUp } from "@clerk/nextjs";
import { AuthCard, authAppearance } from "@/app/(auth)/auth-card";
import { authDestination, inviteAuthPath, invitePath } from "@/lib/invite-path";

const SignUpPage = async ({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) => {
  const invite = authDestination((await searchParams).invite);
  const signInUrl = inviteAuthPath("sign-in", invite);

  return (
    <AuthCard
      prompt="Already have an account?"
      linkHref={signInUrl}
      linkText="Sign in"
    >
      <SignUp
        signInUrl={signInUrl}
        forceRedirectUrl={invite ? invitePath(invite) : "/"}
        appearance={authAppearance}
      />
    </AuthCard>
  );
};

export default SignUpPage;
