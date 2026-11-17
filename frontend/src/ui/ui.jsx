// DIWH shared UI: thin wrappers over MUI so pages keep one small API.
// Component looks live in ./theme.js (MUI overrides). Layout and the plain
// containers below use Tailwind classes mapped to the same tokens.
//
// Suggested location: frontend/src/ui/ui.jsx

import { useId, useState } from "react";
import MuiButton from "@mui/material/Button";
import MuiChip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import FormControl from "@mui/material/FormControl";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import OutlinedInput from "@mui/material/OutlinedInput";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

const cx = (...names) => names.filter(Boolean).join(" ");

// ---------------------------------------------------------------------------
// Typography (sizes and weights are theme variants)
// ---------------------------------------------------------------------------

export function H1(props) {
  return <Typography variant="h1" {...props} />;
}

export function H2(props) {
  return <Typography variant="h2" {...props} />;
}

export function H3(props) {
  return <Typography variant="h3" {...props} />;
}

export function H4(props) {
  return <Typography variant="h4" {...props} />;
}

/** Body text. `muted` for secondary text, `small` for 13px. */
export function Text({ muted = false, small = false, as = "p", ...rest }) {
  return (
    <Typography
      variant={small ? "body2" : "body1"}
      component={as}
      color={muted ? "text.secondary" : undefined}
      {...rest}
    />
  );
}

/** The small uppercase label above a group, e.g. "DIMENSIONS". */
export function SectionLabel({ as = "h3", ...rest }) {
  return <Typography variant="overline" component={as} color="text.secondary" {...rest} />;
}

/** Accepts MUI Link props, so `component={RouterLink} to="/signup"` works. */
export function TextLink(props) {
  return <Link {...props} />;
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

function Field({ id, label, labelAside, message, error, disabled, required, children }) {
  return (
    <FormControl
      fullWidth
      error={Boolean(error)}
      disabled={disabled}
      required={required}
      className="gap-1.5"
    >
      {(label || labelAside) && (
        <div className="flex items-baseline justify-between gap-3">
          {label && <FormLabel htmlFor={id}>{label}</FormLabel>}
          {labelAside}
        </div>
      )}
      {children}
      {message && <FormHelperText id={`${id}-message`}>{message}</FormHelperText>}
    </FormControl>
  );
}

/**
 * Text input with label, optional hint and error. The error replaces the hint.
 * Native attributes not known to MUI (maxLength, pattern) go in
 * slotProps={{ input: { ... } }}.
 *
 *   <Input label="Email" type="email" autoComplete="email"
 *          value={email} onChange={(e) => setEmail(e.target.value)}
 *          error={errors.email} />
 */
export function Input({ label, labelAside, hint, error, id, disabled, required, ...rest }) {
  const autoId = useId();
  const inputId = id || autoId;
  const message = error || hint;
  return (
    <Field
      id={inputId}
      label={label}
      labelAside={labelAside}
      message={message}
      error={error}
      disabled={disabled}
      required={required}
    >
      <OutlinedInput
        id={inputId}
        aria-describedby={message ? `${inputId}-message` : undefined}
        {...rest}
      />
    </Field>
  );
}

/** Password input with a Show / Hide toggle. Takes the same props as Input. */
export function PasswordInput({
  label = "Password",
  labelAside,
  hint,
  error,
  id,
  disabled,
  required,
  ...rest
}) {
  const autoId = useId();
  const inputId = id || autoId;
  const message = error || hint;
  const [shown, setShown] = useState(false);
  return (
    <Field
      id={inputId}
      label={label}
      labelAside={labelAside}
      message={message}
      error={error}
      disabled={disabled}
      required={required}
    >
      <OutlinedInput
        id={inputId}
        type={shown ? "text" : "password"}
        aria-describedby={message ? `${inputId}-message` : undefined}
        endAdornment={
          <InputAdornment position="end">
            <MuiButton
              variant="text"
              aria-pressed={shown}
              aria-controls={inputId}
              onClick={() => setShown((value) => !value)}
            >
              {shown ? "Hide" : "Show"}
            </MuiButton>
          </InputAdornment>
        }
        {...rest}
      />
    </Field>
  );
}

const BUTTON_VARIANT = { primary: "contained", secondary: "outlined", text: "text" };

/**
 * Button. variant: "primary" | "secondary" | "text".
 * MUI buttons default to type="button", so it never submits a form by accident.
 */
export function Button({ variant = "primary", ...rest }) {
  return <MuiButton variant={BUTTON_VARIANT[variant]} {...rest} />;
}

/** Toggle chip, e.g. "Hanging clothes". Children become the label. */
export function Chip({ selected = false, children, ...rest }) {
  return (
    <MuiChip variant="outlined" clickable label={children} aria-pressed={selected} {...rest} />
  );
}

/**
 * Segmented control, e.g. 3D / Over photo / AR.
 *
 *   <Segmented label="View" value={view} onChange={setView}
 *              options={[{ value: "3d", label: "3D" }, { value: "photo", label: "Over photo" }]} />
 */
export function Segmented({ label, options, value, onChange, className }) {
  return (
    <ToggleButtonGroup
      exclusive
      value={value}
      // MUI passes null when the selected option is clicked again; keep one selected.
      onChange={(event, next) => {
        if (next !== null) onChange(next);
      }}
      aria-label={label}
      className={className}
    >
      {options.map((option) => (
        <ToggleButton key={option.value} value={option.value}>
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

// ---------------------------------------------------------------------------
// Containers
// ---------------------------------------------------------------------------

/** Section or form surface. Border and radius come from the theme's MuiPaper override. */
export function Card({ className, ...rest }) {
  return <Paper variant="outlined" className={cx("p-4", className)} {...rest} />;
}

/**
 * Loading spinner in the accent colour. Fills the screen and centres itself,
 * so a page or route guard can return it while data loads.
 *
 *   if (loading) return <Spinner />;
 */
export function Spinner({ label = "Loading", size = 40, className }) {
  return (
    <div className={cx("flex min-h-screen items-center justify-center bg-page", className)}>
      <img src="/loading-spinner.svg" width={size} height={size} alt={label} />
    </div>
  );
}

// Callout and Stack are plain Tailwind; their tokens come from the MUI theme.

const CALLOUT_TONE = { accent: "bg-accent-soft", danger: "bg-danger-soft" };

/** Tinted box for a check or a note. tone: "accent" | "danger". */
export function Callout({ tone = "accent", className, ...rest }) {
  return <div className={cx("rounded-md p-4", CALLOUT_TONE[tone], className)} {...rest} />;
}

// Full class names so Tailwind's scanner finds them. 4/8/12/16/24/32 px.
const GAP = { xs: "gap-1", sm: "gap-2", md: "gap-3", lg: "gap-4", xl: "gap-6", xxl: "gap-8" };

/** Vertical stack with a gap from the spacing scale: "xs" to "xxl", or a number of px. */
export function Stack({ gap = "lg", className, style, ...rest }) {
  const numeric = typeof gap === "number";
  return (
    <div
      className={cx("flex flex-col", !numeric && GAP[gap], className)}
      style={numeric ? { gap, ...style } : style}
      {...rest}
    />
  );
}