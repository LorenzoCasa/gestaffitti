export default function LoadingScreen() {
  return (
    <div className="ga-center" role="status" aria-live="polite">
      <div className="ga-brand" style={{ padding: 0 }}>GestAffitti</div>
      <div className="ga-spinner" aria-label="Caricamento" />
    </div>
  );
}
