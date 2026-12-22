import { useEffect, useState } from 'react';
import { Stack, Text } from '../../ui/ui';
import { wallMount } from '../../engine';
import { tapeText } from './tapeText';

// How the unit is fixed to the back wall: the rail under the top shelf of each section and
// the found studs its screws go into, then whatever the engine has to say about them.
// It shows where the studs are, which the user marked, and no size to cut: a rail's length
// belongs in the cut list, which gives sizes only for a space measured with a tape.
// Shows nothing for a space with no parts, or one that has no size yet.
export default function WallFixing({ design }) {
    const [mount, setMount] = useState(null);
    const { zone, parts } = design;

    // wallMount is async. `current` drops an answer that arrives after the design changed again.
    useEffect(() => {
        let current = true;
        wallMount({ zone, parts }).then((result) => {
            if (current) setMount(result);
        });
        return () => { current = false };
    }, [zone, parts]);

    if (!mount?.ready || parts.length === 0) return null;

    // Where the screws of one rail go: each found stud's place, as a tape reads it from the left wall.
    const studsOf = (rail) => mount.fixings.filter((fixing) => fixing.rail === rail.id).map((fixing) => tapeText(fixing.x));
    const count = mount.rails.length === 1 ? "1 rail" : `${mount.rails.length} rails`;

    return (
        <section aria-label="Fixing to the wall" className="max-w-sm mx-auto px-6 pt-6">
            <Stack gap="sm">
                <Text small className="font-medium">Fixing to the wall</Text>
                {mount.rails.length > 0 && (
                    <Text small>
                        A rail under the top shelf of a section is screwed into the studs you find.
                        It keeps the unit from tipping. The panels carry the weight to the floor.
                    </Text>
                )}
                {mount.rails.length > 0 && (
                    <table className="w-full text-left text-sm">
                        <caption className="pb-2 text-left">{count}, numbered from the left wall. Studs are in inches from the left wall.</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="py-1 font-medium">Rail</th>
                                <th scope="col" className="py-1 font-medium">Screw into the stud at</th>
                            </tr>
                        </thead>
                        <tbody>
                            {mount.rails.map((rail, i) => (
                                <tr key={rail.id}>
                                    <th scope="row" className="py-1 font-normal">Rail {i + 1}</th>
                                    <td>{studsOf(rail).join(", ") || "No stud found yet"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {mount.notes.length > 0 && (
                    <ul className="list-disc pl-5">
                        {mount.notes.map((note) => (
                            <li key={note.what}><Text small as="span">{note.message}</Text></li>
                        ))}
                    </ul>
                )}
            </Stack>
        </section>
    );
}