const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center bg-white p-6 font-sans text-neutral-900 sm:py-8">
      <div className="w-full max-w-[480px]">
        <p className="mb-6 flex items-center justify-center gap-2.5 text-lg font-semibold tracking-tight">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center gap-0.5 rounded-lg bg-[#090B0E] text-[#0EA5E9]"
          >
            <span className="h-2 w-[3px] -skew-x-12 rounded-[1px] bg-current" />
            <span className="h-4 w-[3px] -skew-x-12 rounded-[1px] bg-current" />
            <span className="h-2.5 w-[3px] -skew-x-12 rounded-[1px] bg-current" />
          </span>
          WaveTalk
        </p>
        {children}
      </div>
    </main>
  );
};

export default AuthLayout;
