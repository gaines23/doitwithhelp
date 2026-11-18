import { useOutletContext } from 'react-router'
import WithDesigns from './Home/WithDesigns'
import NoDesigns from './Home/NoDesigns'

export default function Home() {
    const { designs, loading, error } = useOutletContext();

    if (loading || error) return null;

    return (
        <div className="px-2 py-10">
           {designs.length > 0 
                ? <WithDesigns /> 
                : <NoDesigns />
            }
        </div>
    )
}