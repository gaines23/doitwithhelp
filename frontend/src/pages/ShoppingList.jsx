import { Link, useParams } from 'react-router';
import { H1, TextLink } from '../ui/ui';

// The shopping list for one design, on a page of its own: what to buy, to read in the
// store or to download.
export default function ShoppingList() {
    const { id } = useParams();

    return (
        // No wider than a Letter page.
        <div className="mx-auto w-full max-w-204 p-5">
            <TextLink component={Link} to={`/designs/${id}`}>Back to the design</TextLink>
            <H1>Shopping list</H1>
        </div>
    );
}