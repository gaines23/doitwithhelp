import { H1, Text } from '../ui/ui';

// The top of a sheet: the app's name, the sheet's title, the design, the measured mark and
// the revision. `sheet` holds design_name, design_kind, revision, generated_on and
// all_measured. On a wide sheet the mark and the revision sit at the right.
export default function SheetHeader({ title, sheet }) {
    return (
        <header className="flex flex-col gap-1.5 border-b-2 border-ink pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <div className="flex flex-col gap-1.5">
                <Text className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">Do It With Help</Text>
                <H1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[40px]">{title}</H1>
                <Text className="text-muted">{sheet.design_name} · {sheet.design_kind}</Text>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mt-0 sm:flex-col sm:items-end sm:gap-1.5">
                {sheet.all_measured && (
                    <Text small as="div" className="flex items-center gap-1.5 rounded-sm border-[1.5px] border-accent px-2.5 py-1 font-semibold text-accent">
                        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2.5 7.5l3 3 6-7" />
                        </svg>
                        All dimensions measured
                    </Text>
                )}
                <Text small className="text-muted">Revision {sheet.revision} · {sheet.generated_on}</Text>
            </div>
        </header>
    );
}