/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useMemo, useEffect } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { midnightEmerald, oledNeon, cleanCorporate } from "./theme";
import { getFeatureControls, DEFAULT_FEATURE_CONTROLS } from "./Services/SheetService";

export const ThemeContext = createContext({
  activeTheme: "oledNeon",
  setTheme: () => {},
  animationsOn: true,
  setAnimationsOn: () => {},
  balanceBanner: "borrowed",
  setBalanceBanner: () => {},
  featureControls: DEFAULT_FEATURE_CONTROLS,
});

const BANNER_OPTIONS = ["borrowed", "lent", "both", "off"];

export const ThemeContextProvider = ({ children }) => {
  const [activeTheme, setActiveTheme] = useState(() => {
    const saved = localStorage.getItem("app_theme");
    return saved === "softPastel" ? "oledNeon" : saved || "oledNeon";
  });

  // In-app animation switch (Settings → Appearance). On by default, whatever the
  // operating system's "reduce animations" setting says.
  const [animationsOn, setAnimationsOn] = useState(
    () => localStorage.getItem("app_animations") !== "off"
  );

  // Person Balances summary card: "borrowed" | "lent" | "both" | "off".
  const [balanceBanner, setBalanceBanner] = useState(() => {
    const saved = localStorage.getItem("app_balance_banner");
    return BANNER_OPTIONS.includes(saved) ? saved : "borrowed";
  });

  useEffect(() => {
    localStorage.setItem("app_balance_banner", balanceBanner);
  }, [balanceBanner]);

  // Admin-set values override the member's own choice (Admin → member → Controls).
  const [featureControls, setFeatureControls] = useState(() => getFeatureControls());
  useEffect(() => {
    const sync = () =>
      setFeatureControls((prev) => {
        const next = getFeatureControls();
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
    window.addEventListener("feature_controls_updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("feature_controls_updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const effectiveAnimationsOn =
    featureControls.animations === "on" ? true : featureControls.animations === "off" ? false : animationsOn;
  const effectiveBalanceBanner =
    featureControls.balanceSummary !== "user" && BANNER_OPTIONS.includes(featureControls.balanceSummary)
      ? featureControls.balanceSummary
      : balanceBanner;

  useEffect(() => {
    localStorage.setItem("app_theme", activeTheme);
  }, [activeTheme]);

  useEffect(() => {
    localStorage.setItem("app_animations", animationsOn ? "on" : "off");
  }, [animationsOn]);

  const currentThemeObj = useMemo(() => {
    switch (activeTheme) {
      case "midnightEmerald": return midnightEmerald;
      case "cleanCorporate": return cleanCorporate;
      case "oledNeon":
      default:
        return oledNeon;
    }
  }, [activeTheme]);

  return (
    <ThemeContext.Provider
      value={{
        activeTheme,
        setTheme: setActiveTheme,
        animationsOn: effectiveAnimationsOn,
        setAnimationsOn,
        balanceBanner: effectiveBalanceBanner,
        setBalanceBanner,
        featureControls,
      }}
    >
      <ThemeProvider theme={currentThemeObj}>
        {children}
      </ThemeProvider>
    </ThemeContext.Provider>
  );
};
