/** Bottone. variant: "primary" | "quiet" | "default" (contorno sottile). */
export default function Button({ variant = "default", size, className = "", type = "button", ...props }) {
  const cls = [
    "ga-btn",
    variant !== "default" && `ga-btn--${variant}`,
    size === "lg" && "ga-btn--lg",
    className,
  ].filter(Boolean).join(" ");
  return <button type={type} className={cls} {...props} />;
}
