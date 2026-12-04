// DIWH theme: the single source for colour, type and the base radius.
// Tailwind reads these through the CSS variables MUI emits (cssVariables: true);
// see the @theme block in src/index.css.
//
// Suggested location: frontend/src/ui/theme.js

import { createTheme } from "@mui/material/styles";

// Flat by default. Only floating surfaces get a shadow: snackbars (6),
// menus and popovers (8), drawers (16) and dialogs (24). The value is the
// tooltip shadow from the prototype. The one exception is the selected
// segment of Segmented, which gets a small lift (see MuiToggleButton).
const POPOUT_SHADOW = "0 4px 14px rgba(0, 0, 0, 0.18)";
const shadows = Array.from({ length: 25 }, (_, level) => (level >= 6 ? POPOUT_SHADOW : "none"));

export const theme = createTheme({
  cssVariables: true,

  palette: {
    primary: { main: "#2F6F5E", dark: "#1F4F42", contrastText: "#FFFFFF" },
    error: { main: "#B3261E" }, // not in the original designs
    text: { primary: "#1B1B19", secondary: "#6E6C66" },
    background: { default: "#F7F6F3", paper: "#FFFFFF" },
    divider: "#E4E2DC",
    diwh: {
      canvas: "#EFEDE8", // behind the 3D view and tag chips
      borderStrong: "#BDB9B0", // input outlines
      accentSoft: "#E3EFEA", // selected chips, callouts
      dangerSoft: "#FBEAE8",
    },
  },

  // borderRadius is MUI's base (inputs, buttons, popouts). The extra keys are
  // DIWH's: sm for small inner controls, lg for sections and form cards, xl spare.
  shape: {
    borderRadius: 10,
    borderRadiusSm: "6px",
    borderRadiusLg: "12px",
    borderRadiusXl: "16px",
  },

  shadows,

  typography: {
    // @fontsource-variable/inter (imported in main.jsx) registers the font as "Inter Variable".
    fontFamily: '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
    h1: { fontSize: "28px", lineHeight: 1.2, fontWeight: 600 },
    h2: { fontSize: "24px", lineHeight: 1.25, fontWeight: 600 },
    h3: { fontSize: "20px", lineHeight: 1.3, fontWeight: 600 },
    h4: { fontSize: "16px", lineHeight: 1.35, fontWeight: 600 },
    body1: { fontSize: "15px", lineHeight: 1.5 },
    body2: { fontSize: "13px", lineHeight: 1.4 },
    overline: {
      fontSize: "11px",
      fontWeight: 500,
      lineHeight: 1.4,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
    },
    button: { fontSize: "15px", fontWeight: 500, textTransform: "none" },
  },

  components: {
    // One border style for every surface:
    // - sections and forms: <Paper variant="outlined"> (the Card component),
    //   1px divider border, lg radius, no shadow
    // - popouts (Menu, Popover, Select, Dialog, Snackbar, Drawer): elevation
    //   Papers, 1px divider border plus the popout shadow
    MuiPaper: {
      styleOverrides: {
        root: ({ theme }) => ({
          variants: [
            {
              // MUI already draws the outlined border in the divider colour.
              props: { variant: "outlined" },
              style: { borderRadius: theme.vars.shape.borderRadiusLg },
            },
            {
              props: ({ variant, elevation }) => variant === "elevation" && elevation > 0,
              style: { border: `1px solid ${theme.vars.palette.divider}` },
            },
          ],
        }),
      },
    },

    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: {
        root: ({ theme }) => ({
          "&.Mui-focusVisible": {
            outline: `2px solid ${theme.vars.palette.primary.main}`,
            outlineOffset: 2,
          },
        }),
      },
    },

    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme }) => ({
          height: 48,
          padding: "0 20px",
          variants: [
            {
              props: { variant: "outlined" },
              style: {
                color: theme.vars.palette.text.primary,
                backgroundColor: theme.vars.palette.background.paper,
                borderColor: theme.vars.palette.divider,
                "&:hover": {
                  borderColor: theme.vars.palette.diwh.borderStrong,
                  backgroundColor: theme.vars.palette.background.paper,
                },
              },
            },
            {
              props: { variant: "text" },
              style: {
                height: 44,
                padding: "0 10px",
                fontSize: "14px",
                "&:hover": {
                  backgroundColor: "transparent",
                  color: theme.vars.palette.primary.dark,
                },
              },
            },
            {
              // Compact button, as in the 3D top bar. Listed last so it also applies to text buttons.
              props: { size: "small" },
              style: {
                height: 36,
                padding: "0 12px",
                fontSize: "14px",
                "& .MuiButton-startIcon > *:nth-of-type(1)": { fontSize: 18 },
              },
            },
          ],
        }),
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          height: 48,
          backgroundColor: theme.vars.palette.background.paper,
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: theme.vars.palette.diwh.borderStrong,
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: theme.vars.palette.diwh.borderStrong,
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: theme.vars.palette.primary.main,
          },
          "&.Mui-error .MuiOutlinedInput-notchedOutline": {
            borderColor: theme.vars.palette.error.main,
          },
          "&.Mui-disabled": {
            backgroundColor: theme.vars.palette.background.default,
          },
          "&.MuiInputBase-adornedEnd": { paddingRight: 6 },
        }),
        input: {
          height: "100%",
          boxSizing: "border-box",
          padding: "0 14px",
          fontSize: "15px",
        },
      },
    },

    MuiFormLabel: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontSize: "13px",
          fontWeight: 500,
          lineHeight: 1.4,
          color: theme.vars.palette.text.primary,
          // The label stays neutral; the helper text carries the error.
          "&.Mui-focused, &.Mui-error": { color: theme.vars.palette.text.primary },
        }),
      },
    },

    MuiFormHelperText: {
      styleOverrides: {
        root: ({ theme }) => ({
          margin: 0,
          fontSize: "13px",
          lineHeight: 1.4,
          color: theme.vars.palette.text.secondary,
          "&.Mui-error": { color: theme.vars.palette.error.main },
        }),
      },
    },

    MuiLink: {
      defaultProps: { underline: "always" },
      styleOverrides: {
        root: ({ theme }) => ({
          textUnderlineOffset: 2,
          "&:hover": { color: theme.vars.palette.primary.dark },
        }),
      },
    },

    MuiChip: {
      styleOverrides: {
        root: ({ theme }) => ({
          height: "auto",
          minHeight: 36,
          borderRadius: 999,
          fontSize: "13px",
          color: theme.vars.palette.text.primary,
          backgroundColor: theme.vars.palette.background.paper,
          borderColor: theme.vars.palette.divider,
          '&[aria-pressed="true"], &[aria-pressed="true"]:hover': {
            backgroundColor: theme.vars.palette.diwh.accentSoft,
            borderColor: theme.vars.palette.primary.main,
            color: theme.vars.palette.primary.main,
            fontWeight: 500,
          },
        }),
        label: { paddingLeft: 14, paddingRight: 14 },
      },
    },

    // Segmented control: a canvas track with the selected segment as a raised
    // white tab, inset 2px. 44px tall in all.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme }) => ({
          gap: 2,
          padding: 2,
          borderRadius: theme.vars.shape.borderRadius,
          backgroundColor: theme.vars.palette.diwh.canvas,
          "& .MuiToggleButtonGroup-grouped": {
            border: 0,
            borderRadius: theme.vars.shape.borderRadiusSm,
            margin: 0,
            // With fullWidth, segments stay equal and inside the track in narrow containers.
            minWidth: 0,
            // The focus ring reaches past the 2px gap; keep it above the selected tab.
            "&.Mui-focusVisible": { zIndex: 1 },
          },
        }),
      },
    },

    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          height: 40,
          padding: "0 12px",
          fontSize: "13px",
          fontWeight: 400,
          lineHeight: 1.4,
          letterSpacing: 0,
          textTransform: "none",
          // text.secondary is 4.49:1 on the canvas track, under AA's 4.5:1 for 13px text.
          color: theme.vars.palette.text.primary,
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: theme.vars.palette.background.paper,
            color: theme.vars.palette.primary.dark,
            fontWeight: 600,
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.1)",
          },
          // size="small": 36px tall in all, the height of a small Button.
          "&.MuiToggleButton-sizeSmall": { height: 32 },
        }),
      },
    },
  },
});

export function getCookie(name) {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) {
    return parts.pop().split(";").shift();
  }
};
