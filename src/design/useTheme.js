import { useEffect, useState } from "react";

const KEY = "ga-theme";
const VALID = ["system", "light", "dark"];

function readStored() {
  try {
    const v = localStorage.getItem(KEY);
    return VALID.includes(v) ? v : "system";
  } catch {
    return "system";
  }
}

/** Tema: "system" (segue il dispositivo), "light" o "dark". Salvato in localStorage. */
export default function useTheme() {
  const [theme, setTheme] = useState(readStored);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch { /* storage non disponibile */ }
  }, [theme]);

  return [theme, setTheme];
}
