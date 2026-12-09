export function PartnerLogosStrip() {
  const logos = (
    <div className="flex shrink-0 items-center gap-10 pr-10 sm:gap-14 sm:pr-14">
      <div className="flex items-center gap-2 opacity-85 transition-opacity hover:opacity-100">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <rect x="1" y="1" width="10" height="10" fill="#F25022" />
          <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
          <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
          <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
        </svg>
        <span className="font-display text-base font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          Microsoft
        </span>
      </div>

      <div className="flex items-center gap-2 opacity-85 transition-opacity hover:opacity-100">
        <svg width="22" height="20" viewBox="0 0 24 20" fill="none">
          <path
            d="M19.35 8.04C18.67 4.59 15.64 2 12 2C9.11 2 6.6 3.64 5.35 6.04C2.34 6.36 0 8.91 0 12C0 15.31 2.69 18 6 18H19C21.76 18 24 15.76 24 13C24 10.36 21.95 8.22 19.35 8.04Z"
            fill="#4285F4"
          />
          <path
            d="M19 18H6C2.69 18 0 15.31 0 12C0 9.87 1.11 7.99 2.79 6.94L7.5 12L12 18H19Z"
            fill="#EA4335"
            opacity="0.25"
          />
        </svg>
        <span className="font-display text-base font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          Google Cloud
        </span>
      </div>

      <div className="flex items-center gap-2 opacity-85 transition-opacity hover:opacity-100">
        <svg width="22" height="18" viewBox="0 0 24 18" fill="none">
          <path
            d="M16.68 1C14.7 1 13.06 2.05 12 3.61C10.94 2.05 9.3 1 7.32 1C3.28 1 0 4.57 0 9C0 13.43 3.28 17 7.32 17C9.56 17 11.36 15.7 12 14.07C12.64 15.7 14.44 17 16.68 17C20.72 17 24 13.43 24 9C24 4.57 20.72 1 16.68 1ZM7.32 14.2C4.7 14.2 2.66 11.9 2.66 9C2.66 6.1 4.7 3.8 7.32 3.8C9.5 3.8 11.2 5.38 11.58 7.64C11.5 8.08 11.45 8.54 11.45 9C11.45 9.46 11.5 9.92 11.58 10.36C11.2 12.62 9.5 14.2 7.32 14.2ZM16.68 14.2C14.5 14.2 12.8 12.62 12.42 10.36C12.5 9.92 12.55 9.46 12.55 9C12.55 8.54 12.5 8.08 12.42 7.64C12.8 5.38 14.5 3.8 16.68 3.8C19.3 3.8 21.34 6.1 21.34 9C21.34 11.9 19.3 14.2 16.68 14.2Z"
            fill="#0081FB"
          />
        </svg>
        <span className="font-display text-base font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
          Meta
        </span>
      </div>

      <div className="flex items-center opacity-85 transition-opacity hover:opacity-100">
        <span className="font-mono text-xl font-black tracking-widest text-[#006699] dark:text-[#38BDF8] whitespace-nowrap">
          IBM
        </span>
      </div>

      <div className="flex items-center opacity-85 transition-opacity hover:opacity-100">
        <span className="font-display text-base font-extrabold tracking-widest text-[#E60000] dark:text-[#FF4D4D] whitespace-nowrap">
          ORACLE
        </span>
      </div>

      <div className="flex items-center opacity-85 transition-opacity hover:opacity-100">
        <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          Deloitte<span className="text-[#86BC25]">.</span>
        </span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
      <div className="group relative z-20 -mt-7 flex items-center gap-6 overflow-hidden rounded-2xl border border-slate-100 bg-white px-6 py-4 shadow-[0_10px_35px_rgba(0,0,0,0.06)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex shrink-0 items-center gap-5">
          <div className="font-display text-sm font-bold tracking-tight text-slate-800 dark:text-slate-100 sm:text-base whitespace-nowrap">
            Trusted by Leading Teams
          </div>
          <div className="hidden h-7 w-px bg-slate-200 dark:bg-slate-700 sm:block" />
        </div>

        <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="animate-marquee flex w-max items-center">
            {logos}
            {logos}
          </div>
        </div>
      </div>
    </div>
  );
}
