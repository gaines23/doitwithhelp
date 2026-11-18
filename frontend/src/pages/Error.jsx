import { Button, H1, SectionLabel, Stack, Text } from '../ui/ui'
import { useNavigate } from 'react-router';

export default function Error() {
    const navigate = useNavigate();
    
    return (
        <main className="w-max max-w-2xl m-auto p-6">
            <Stack gap="xl" className="w-max h-max max-w-2xl m-auto">
                <div className="flex items-center justify-center">
                    <img src="/closet-error.svg" width={160} height={160} alt="" />
                </div>

                <Stack gap="sm" className="w-max mx-auto text-center">
                    <SectionLabel className="text-muted m-auto">SOMETHING WENT WRONG</SectionLabel>
                    <H1 className="mx-auto font-bold">Page didn't load</H1>
                    <Text className="text-muted mx-auto text-sm">
                        The problem is on our end. Try again in a moment.
                    </Text>
                </Stack>

                <span className="flex w-max mx-auto">
                    <Button 
                        className="mx-1"
                        onClick={() => navigate(0)}
                    >
                        Try again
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
