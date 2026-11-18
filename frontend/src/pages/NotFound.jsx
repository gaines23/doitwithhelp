import { Button, H1, SectionLabel, Stack, Text } from '../ui/ui'
import { useNavigate } from 'react-router';

export default function NotFound() {
    const navigate = useNavigate();
    
    return (
        <main className="w-max max-w-2xl m-auto p-6">
            <Stack gap="xl" className="w-max h-max max-w-2xl m-auto">
                <div className="flex items-center justify-center">
                    <img src="/closet-not-found.svg" width={160} height={160} alt="" />
                </div>

                <Stack gap="sm" className="w-max mx-auto text-center">
                    <SectionLabel className="text-muted m-auto">ERROR 404</SectionLabel>
                    <H1 className="mx-auto font-bold">We can't find that page</H1>
                    <Text className="text-muted mx-auto text-sm">
                        The link may be out of date, or the design may have been deleted
                    </Text>
                </Stack>

                <span className="flex w-max mx-auto">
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
        </main>
    )
}
