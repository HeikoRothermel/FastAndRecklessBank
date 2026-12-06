import { useEffect, useState } from "react";

const storageKey = "bank-color-theme";
const darkPreference = "(prefers-color-scheme: dark)";

function storedTheme() {
  try {
    const theme = window.localStorage.getItem(storageKey);
    return theme === "light" || theme === "dark" ? theme : null;
  } catch {
    return null;
  }
}

export function useColorTheme() {
  const [manualTheme, setManualTheme] = useState(storedTheme);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.(darkPreference)?.matches ?? false,
  );
  const theme = manualTheme ?? (systemDark ? "dark" : "light");

  useEffect(() => {
    if (manualTheme) return;

    const preference = window.matchMedia?.(darkPreference);
    if (!preference) return;

    function updateTheme(event) {
      setSystemDark(event.matches);
    }

    preference.addEventListener("change", updateTheme);
    updateTheme(preference);
    return () => preference.removeEventListener("change", updateTheme);
  }, [manualTheme]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setManualTheme(nextTheme);
    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch {
      // The preference still applies for this visit if storage is unavailable.
    }
  }

  return { theme, toggleTheme };
}
