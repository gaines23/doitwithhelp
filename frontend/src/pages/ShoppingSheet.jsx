import { H1, H2, Text, TextLink } from '../ui/ui';
import { lengthText } from '../engine';

// The shopping list as a sheet of paper. Everything on it comes from `sheet`, a plain
// object the page builds. The sheet works nothing out, so a PDF can show the same object.
// A class with sm: is for a window 640 px wide or more; the one before it is the phone's.
export default function ShoppingSheet({ sheet }) {
    if (sheet.not_ready.length > 0) {
        return (
            <article className="bg-surface p-5">
                <H1>Shopping list</H1>
                <Text>The shopping list for {sheet.design_name} is not ready yet.</Text>
                <ul className="list-disc pl-5">
                    {sheet.not_ready.map((msg) => <Text as="li" key={msg}>{msg}</Text>)}
                </ul>
            </article>
        )
    }

    const count = sheet.materials.length;

    return (
        <article className="flex flex-col gap-6 bg-surface px-5 pt-7 pb-6 sm:px-14 sm:pt-13 sm:pb-11">
            {/* On a wide sheet the mark and the revision sit at the right of the header. */}
            <header className="flex flex-col gap-1.5 border-b-2 border-ink pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
                <div className="flex flex-col gap-1.5">
                    <Text className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">Do It With Help</Text>
                    <H1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[40px]">Shopping list</H1>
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

            <section aria-label="Materials">
                <div className="flex items-baseline justify-between pb-1">
                    <H2 className="text-xl font-bold">Materials</H2>
                    <Text small className="text-muted">
                        {count} {count === 1 ? "thing" : "things"} to buy
                        <span className="hidden sm:inline"> · tick each one off</span>
                    </Text>
                </div>
                <ul>
                    {sheet.materials.map((row) => (
                        <li key={row.id} className="flex items-start gap-3.5 border-b border-line-strong py-4 sm:gap-4.5">
                            {/* A box to tick on paper or with a thumb. Decoration, not a form control. */}
                            <span aria-hidden="true" className="mt-0.5 size-6.5 shrink-0 rounded-[3px] border-2 border-ink sm:mt-1 sm:size-6" />
                            <div className="flex w-17.5 shrink-0 flex-col gap-0.5 sm:w-27">
                                <p className="text-[28px] leading-none font-bold sm:text-3xl">{row.qty}</p>
                                <Text small className="text-muted">{row.unit}</Text>
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                                <Text className="text-lg leading-tight font-semibold sm:text-[19px]">
                                    {row.name}
                                    {row.unverified && <span className="ml-2 rounded-sm border-[1.5px] border-ink px-1.5 align-middle text-xs">Unverified</span>}
                                </Text>
                                {row.spec && <Text className="text-base sm:text-[15px]">{row.spec}</Text>}
                                {row.lengths && (
                                    <>
                                        <ul className="flex flex-wrap gap-1.5 sm:gap-2">
                                            {row.lengths.map((length, index) => (
                                                <Text as="li" key={index} className="rounded-sm border-[1.5px] border-ink px-2.5 py-1 font-semibold">{lengthText(length)}</Text>
                                            ))}
                                        </ul>
                                        <Text small className="text-muted">{lengthText(row.total_length)} in all</Text>
                                    </>
                                )}

                                {/* Not for paper: hidden when the page is printed. */}
                                {row.links?.length > 0 && (
                                    <Text small className="text-muted print:hidden">
                                        Search:{" "}
                                        {row.links.map((link, index) => (
                                            <span key={link.store}>
                                                {index > 0 && " · "}
                                                <TextLink href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`Search ${link.store} for ${row.name}`}>
                                                    {link.store}
                                                </TextLink>
                                            </span>
                                        ))}
                                    </Text>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </section>

            <footer className="border-t border-ink pt-3">
                <Text className="max-w-118 text-xs leading-[1.45] text-muted">
                    This list matches revision {sheet.revision} of your design. If you change the design, download a new list before you shop.
                </Text>
            </footer>
        </article>
    );
}