import { Button, H1, SectionLabel, Stack, Text } from '../ui/ui'
import { useNavigate } from 'react-router';

// as: the outer element. "main" as a page of its own; EditorLayout passes "div" because it
// shows this inside Layout's <main>.
export default function NotFound({ as: Root = "main" }) {
    const navigate = useNavigate();

    return (
        <Root className="w-full max-w-2xl m-auto p-6">
            <Stack gap="xl" className="h-max max-w-2xl m-auto">
                <div className="flex items-center justify-center">
                    <img src="/closet-not-found.svg" width={160} height={160} alt="" />
                </div>

                <Stack gap="sm" className="mx-auto text-center">
                    <SectionLabel className="text-muted m-auto">ERROR 404</SectionLabel>
                    <H1 className="mx-auto font-bold">We can't find that page</H1>
                    <Text className="text-muted mx-auto text-sm">
                        The link may be out of date, or the design may have been deleted
                    </Text>
                </Stack>

                <span className="flex flex-wrap justify-center gap-y-2 mx-auto">
                    <Button
                        className="mx-1"
                        onClick={() => navigate(-1)}
                    >
                        Go back
                    </Button>
                    <Button
                        className="mx-1"
                        onClick={() => navigate("/designs/new")}
                    >
                        Start new design
                    </Button>
                </span>
            </Stack>
        </Root>
    )
}
