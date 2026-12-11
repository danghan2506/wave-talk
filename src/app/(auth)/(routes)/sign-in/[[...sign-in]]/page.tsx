import { SignIn } from "@clerk/nextjs";
import { AuthCard, authAppearance } from "@/app/(auth)/auth-card";
import { authDestination, inviteAuthPath, invitePath } from "@/lib/invite-path";

const SignInPage = async ({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) => {
  const invite = authDestination((await searchParams).invite);
  const signUpUrl = inviteAuthPath("sign-up", invite);

  return (
    <AuthCard
      prompt="Don't have an account?"
      linkHref={signUpUrl}
      linkText="Sign up"
    >
      <SignIn
        signUpUrl={signUpUrl}
        forceRedirectUrl={invite ? invitePath(invite) : "/"}
        appearance={authAppearance}
      />
    </AuthCard>
  );
};

export default SignInPage;
