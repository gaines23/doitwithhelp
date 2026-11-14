import { useEffect, useState } from 'react';
import {
  Button,
  Callout,
  Card,
  H1,
  Input,
  PasswordInput,
  Stack,
  Text,
  TextLink,
} from "../ui/ui.jsx";

const THROTTLED = "Too many attempts. Wait a minute and try again.";
const UNKNOWN = "Something went wrong. Try again.";

/**
 * onSubmit({ email, password }) returns a Promise. On failure it rejects with
 * an error carrying `status` and the parsed JSON `body`, which is what the
 * api.js wrapper will throw. On success the parent navigates away.
 */

export default function Login({ onSubmit, signupEnabled = false }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();

        const missing = {};
        if (!email.trim()) missing.email = "Enter email.";
        if(!password) missing.password = "Enter password.";

        setFieldErrors(missing);
        setFormError("");
        if (Object.keys(missing).length > 0) return;

        setSubmitting(true);
        try {
            await onSubmit({ email: email.trim(), password });
        } catch (error) {
            const body = error.body ?? {};
            setFieldErrors({ email: body.email?.[0], password: body.password?.[0] });
            if (error.status === 429) setFormError(THROTTLED);
            else if (body.detail) setFormError(body.detail);
            else if (!body.email && !body.password) setFormError(UNKNOWN);
        } finally {
            setSubmitting(false);
        }

    }

    return (
        <main className="flex min-h-dvh items-center justify-center px-4 py-12">
            <Stack gap="xl" className="w-full max-w-sm">
                <Stack gap="xs">
                    <span className="flex items-baseline gap-1 w-max mx-auto">
                        <Text large xl variant="h4">DIWH</Text>
                        <Text small muted>Do It With Help</Text>      
                    </span>
                    <H1 className="w-max mx-auto">Log in</H1>
                </Stack>

                <Card>
                    <form noValidate onSubmit={handleSubmit}>
                        <Stack gap="lg">
                            {formError && (
                                <Callout tone="danger" role="alert">
                                    <Text small className="text-danger">
                                        {formError}
                                    </Text>
                                </Callout>
                            )}

                            <Input 
                                label="Email"
                                type="email"
                                name="email"
                                autoComplete="email"
                                autoFocus
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                error={fieldErrors.email}
                            />

                            <PasswordInput 
                                label="Password"
                                name="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                error={fieldErrors.password}
                            />

                            <Button type="submit" fullWidth disabled={submitting}>
                                {submitting ? "Logging in..." : "Log in"}
                            </Button>
                        </Stack>
                    </form>
                </Card>

                {signupEnabled && (
                    <Text small muted className="text-center">
                        No account ? <TextLink href="/signup">Sign up</TextLink>
                    </Text>
                )}

            </Stack>
        </main>
    )
}
