import { H1, H2, Text, TextLink } from '../ui/ui';
import { lengthText } from '../engine';
import { STATUS_WORDS } from './shoppingRows';
import SheetHeader from './SheetHeader';

// How a tool's row looks for each status. No status is told by colour alone: each has its
// own words, and the two that need doing have a border, solid or dashed. `order` puts what
// is still to get first on a phone; from 640 px wide the rows keep the order they come in.
const TOOL_LOOK = {
    get: { order: "order-1 sm:order-none", name: "font-semibold", words: "rounded-sm border-[1.5px] border-ink px-2 py-0.5 font-semibold" },
    unknown: { order: "order-2 sm:order-none", name: "font-semibold", words: "rounded-sm border-[1.5px] border-dashed border-ink px-2 py-0.5 font-semibold" },
    have: { order: "order-3 sm:order-none", name: "font-medium", words: "text-muted" },
};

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
            <SheetHeader title="Shopping list" sheet={sheet} />

            <section aria-label="Materials">
                <div className="flex items-baseline justify-between pb-1">
                    <H2 className="text-xl font-bold">Materials</H2>
                    <Text small className="text-muted">
                        {count} {count === 1 ? "thing" : "things"} to buy
                        <span className="hidden sm:inline"> · tick each one off</span>
                    </Text>
                </div>
                {count === 0 && <Text>Nothing to buy yet.</Text>}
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
                                        <Text small className="text-muted">{lengthText(row.total_length)} altogether</Text>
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

            {sheet.notes?.length > 0 && (
                <section aria-label="Not in this list">
                    <H2 className="pb-1 text-xl font-bold">Not in this list</H2>
                    <ul className="list-disc pl-5">
                        {sheet.notes.map((note) => <Text as="li" key={note}>{note}</Text>)}
                    </ul>
                </section>
            )}

            {sheet.tools?.length > 0 && (
                <section aria-label="Tools for this build">
                    <div className="flex items-baseline justify-between pb-1">
                        <H2 className="text-xl font-bold">Tools for this build</H2>
                        <Text small className="text-muted">From your <span className="hidden sm:inline">tool </span>answers</Text>
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-7">
                        {sheet.tools.map((tool) => (
                            <li key={tool.id} className={`flex items-center justify-between gap-3 border-b border-line-strong py-2.5 ${TOOL_LOOK[tool.status].order}`}>
                                <Text className={`text-base ${TOOL_LOOK[tool.status].name}`}>{tool.name}</Text>
                                <Text small as="span" className={TOOL_LOOK[tool.status].words}>{STATUS_WORDS[tool.status]}</Text>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <footer className="border-t border-ink pt-3">
                <Text className="max-w-118 text-xs leading-[1.45] text-muted">
                    This list matches revision {sheet.revision} of your design. If you change the design, download a new list before you shop.
                </Text>
            </footer>
        </article>
    );
}