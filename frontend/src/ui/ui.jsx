import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";

import { useId, useState } from "react";
import MuiButton from "@mui/material/Button";
import MuiCheckbox from "@mui/material/Checkbox";
import MuiChip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import OutlinedInput from "@mui/material/OutlinedInput";
import Paper from "@mui/material/Paper";
import MuiSelect from "@mui/material/Select";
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
      color={muted ? "textSecondary" : undefined}
      {...rest}
    />
  );
}

/** The small uppercase label above a group, e.g. "DIMENSIONS". */
export function SectionLabel({ as = "h3", ...rest }) {
  return <Typography variant="overline" component={as} color="textSecondary" {...rest} />;
}

/** Accepts MUI Link props, so `component={RouterLink} to="/signup"` works. */
export function TextLink(props) {
  return <Link {...props} />;
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

function Field({ id, label, labelAside, message, error, disabled, required, labelProps, children }) {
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
          {label && (
            <FormLabel id={`${id}-label`} htmlFor={id} {...labelProps}>
              {label}
            </FormLabel>
          )}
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

/**
 * Checkbox with a label, and an optional hint or error under it. The error replaces the hint.
 * onChange gets true or false, so a state setter works as is. className goes on the outer
 * wrapper. Other props (name, value, defaultChecked) go to MUI's Checkbox; attributes for the
 * <input> itself, such as aria-* or a ref, go in slotProps={{ input: { ... } }}.
 * Spacing is set for the default size. Keep stacked checkboxes 8px apart or more (Stack gap
 * "sm"): each box's click area reaches 10px above and below its row.
 *
 *   <Checkbox label="Drawers" hint="A toe kick and three drawers at the bottom"
 *             checked={drawers} onChange={setDrawers} />
 */
export function Checkbox({
  label,
  hint,
  error,
  id,
  disabled,
  required,
  onChange,
  className,
  slotProps,
  ...rest
}) {
  const autoId = useId();
  const inputId = id || autoId;
  const message = error || hint;
  // The hint or error describes the box. aria-invalid is always set: without it Chrome reports
  // a required box as invalid before there is an error. A caller's slotProps.input goes on top
  // (MUI takes it as an object or a function), so it can still reach the <input>.
  const ownInput = {
    "aria-describedby": message ? `${inputId}-message` : undefined,
    "aria-invalid": Boolean(error),
  };
  const callerInput = slotProps?.input;
  const input =
    typeof callerInput === "function"
      ? (ownerState) => ({ ...ownInput, ...callerInput(ownerState) })
      : { ...ownInput, ...callerInput };
  return (
    <FormControl error={Boolean(error)} disabled={disabled} className={className}>
      {/* items-start and -my-2.5 put the box beside the label's first line, however long the
          label, and keep the row as tall as the label so the hint sits the same distance below. */}
      <FormControlLabel
        label={label}
        required={required}
        className="items-start"
        control={
          <MuiCheckbox
            id={inputId}
            className="-my-2.5"
            onChange={(event) => onChange?.(event.target.checked)}
            slotProps={{ ...slotProps, input }}
            {...rest}
          />
        }
      />
      {/* ml lines the message up with the label text: the box is 1.5rem + 18px wide (MUI sizes
          its icon in rem), pulled 11px left. Not ml-7.75, which matches only at a 16px font. */}
      {message && (
        <FormHelperText id={`${inputId}-message`} className="mt-1 ml-[calc(1.5rem+7px)]">
          {message}
        </FormHelperText>
      )}
    </FormControl>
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

/**
 * Dropdown with a label, and an optional hint or error under it. The error replaces the hint.
 * The field and the list it opens are white. Pass value; onChange gets the chosen option's
 * value, so a state setter works as is. placeholder shows, in the muted grey, while the value
 * matches no option ("" until something is chosen). An option's value can be "" too, as in
 * { value: "", label: "No change" }. Other props (name, className, MenuProps) go to MUI's Select.
 *
 *   <Dropdown label="Space" placeholder="Choose a space" value={space} onChange={setSpace}
 *             options={[{ value: "closet", label: "Closet" }, { value: "garage", label: "Garage" }]} />
 */
export function Dropdown({
  label,
  labelAside,
  hint,
  error,
  id,
  disabled,
  required,
  options,
  value,
  onChange,
  placeholder,
  inputProps,
  SelectDisplayProps,
  ...rest
}) {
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
      // MUI's field is a div, which a <label for> can't point to (Chrome lists it as an issue).
      // A span names the field just the same, through labelId, and MUI focuses it on a click.
      labelProps={{ htmlFor: undefined, component: "span", className: "cursor-default" }}
    >
      <MuiSelect
        id={inputId}
        labelId={label ? `${inputId}-label` : undefined}
        aria-describedby={message ? `${inputId}-message` : undefined}
        value={value ?? ""}
        onChange={(event) => onChange?.(event.target.value)}
        // Shows the chosen option's label, even for an option whose value is "" (MUI shows
        // nothing for "" on its own), and otherwise the placeholder. String() matches options
        // the way MUI does, so a value of 2 shows the option "2".
        displayEmpty
        renderValue={(chosen) => {
          const option = options.find((option) => String(option.value) === String(chosen));
          if (option) return option.label;
          return placeholder && <span className="text-muted">{placeholder}</span>;
        }}
        inputProps={{
          ...inputProps,
          // When a form's check stops on an empty required Dropdown, the browser focuses MUI's
          // hidden <input>. Pass focus on to the field, so it shows and the keys open the list.
          onFocusCapture: () => document.getElementById(inputId)?.focus(),
        }}
        // The theme gives inputs no vertical padding, so MUI's clickable part would be one line
        // tall in the middle of the field. It fills the field, so a click anywhere opens the list.
        // pr keeps the text clear of the arrow, which MUI sizes in rem, 7px from the edge.
        SelectDisplayProps={{
          // A disabled field can't take focus, so Chrome leaves its value out and a screen
          // reader hears only the label. Name it by the label and the shown value instead.
          ...(disabled && label && { "aria-labelledby": `${inputId}-label ${inputId}` }),
          ...SelectDisplayProps,
          className: cx(
            "h-full content-center pr-[calc(1.5rem+8px)]",
            SelectDisplayProps?.className,
          ),
        }}
        {...rest}
      >
        {options.map((option) => (
          // Long options wrap instead of running out of the list. The keyboard focus ring is
          // drawn inside the option, where the list doesn't clip it. The chosen option is bold,
          // so its faint tint isn't the only thing that marks it.
          <MenuItem
            key={option.value}
            value={option.value}
            className="whitespace-normal [&.Mui-focusVisible]:-outline-offset-2 [&.Mui-selected]:font-semibold"
          >
            {option.label}
          </MenuItem>
        ))}
      </MuiSelect>
    </Field>
  );
}

/** Toggle chip, e.g. "Hanging clothes". Children become the label. */
export function Chip({ selected = false, children, ...rest }) {
  return (
    <MuiChip variant="outlined" clickable label={children} aria-pressed={selected} {...rest} />
  );
}

/**
 * Segmented control, e.g. 3D / Over photo / AR. `fullWidth` fills the container
 * and splits it into equal segments. size="small" is 36px tall, to sit beside small buttons.
 *
 *   <Segmented label="View" value={view} onChange={setView}
 *              options={[{ value: "3d", label: "3D" }, { value: "photo", label: "Over photo" }]} />
 */
export function Segmented({ label, options, value, onChange, fullWidth = false, size = "medium", className }) {
  return (
    <ToggleButtonGroup
      exclusive
      fullWidth={fullWidth}
      size={size}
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
export function Card({ padded = true, className, ...rest }) {
  return <Paper variant="outlined" className={cx(padded && "p-4", className)} {...rest} />;
}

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

export function ConfirmDialog({ open, title, children, confirmLabel = "OK", onConfirm, onCancel }) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onCancel} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onCancel}>Cancel</Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}