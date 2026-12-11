import type { SignUp } from "@clerk/nextjs";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const authAppearance = {
  layout: {
    socialButtonsPlacement: "bottom",
    socialButtonsVariant: "blockButton",
  },
  variables: {
    colorPrimary: "#4f46e5",
    colorForeground: "#1e293b",
    colorMutedForeground: "#64748b",
    colorBackground: "transparent",
    colorInput: "#f8fafc",
    colorInputForeground: "#0f172a",
    borderRadius: "0.875rem",
    spacing: "0.95rem",
  },
  elements: {
    rootBox: "w-full! min-w-0!",
    cardBox: "w-full! min-w-0! overflow-visible! rounded-none! shadow-none!",
    card: "m-0! w-full! min-w-0! rounded-none! border-none! bg-transparent! p-0! shadow-none!",
    header: "w-full! items-start! text-left!",
    headerTitle: "text-left! text-2xl! font-bold! tracking-tight! text-slate-900!",
    headerSubtitle: "text-left! text-xs! font-medium! text-slate-500!",
    socialButtonsBlockButton:
      "border border-slate-200 bg-white py-2.5 font-medium text-slate-700 shadow-sm hover:bg-slate-50",
    socialButtonsBlockButtonText: "text-xs font-semibold text-slate-700",
    socialButtonsBlockButtonArrow: "hidden",
    dividerLine: "bg-slate-200/80",
    dividerText: "text-[10px] font-semibold uppercase tracking-wider text-slate-400",
    formFieldLabel: "text-xs font-semibold text-slate-600",
    formFieldInput: "text-base! sm:text-sm!",
    formButtonPrimary: "text-sm font-bold",
  },
} satisfies NonNullable<ComponentProps<typeof SignUp>["appearance"]>;

export function AuthCard({
  children,
  prompt,
  linkHref,
  linkText,
}: {
  children: ReactNode;
  prompt: string;
  linkHref: string;
  linkText: string;
}) {
  return (
    <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-100/40 sm:p-10">
      {children}
      <p className="mt-6 border-t border-slate-200/80 pt-5 text-center text-xs font-medium text-slate-500">
        {prompt}{" "}
        <Link
          href={linkHref}
          className="ml-1 font-semibold text-indigo-600 underline-offset-4 hover:text-indigo-700 hover:underline"
        >
          {linkText}
        </Link>
      </p>
    </div>
  );
}
