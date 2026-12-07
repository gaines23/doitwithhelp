import RedoRounded from '@mui/icons-material/RedoRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Button } from '../../ui/ui';

// The Undo and Redo buttons. The editor panel and the selected-part panel both show them,
// so an edit to a selected part can be undone without going back to the design.
export default function UndoRedo({ canUndo, canRedo, dispatch }) {
    return (
        <div className="w-max ml-auto">
            <Button variant="secondary" size="small" aria-label="Undo" disabled={!canUndo} onClick={() => dispatch({ type: "undo" })}>
                <UndoRounded fontSize="small" />
            </Button>
            <Button variant="secondary" size="small" aria-label="Redo" disabled={!canRedo} onClick={() => dispatch({ type: "redo" })}>
                <RedoRounded fontSize="small" />
            </Button>
        </div>
    );
}
