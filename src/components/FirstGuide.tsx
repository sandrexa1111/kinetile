export function FirstGuide({ onDismiss }: { onDismiss: () => void }) {
  return (
    <section className="guide" aria-label="First visit">
      <ol>
        <li><strong>Load sample.</strong> Press “Run your first experiment”. It lays the Aisle Three cards.</li>
        <li><strong>Run.</strong> The vehicle stops on the card that fails.</li>
        <li><strong>Repair / Stress.</strong> Read the verified repair, apply it, then stress the program on the table.</li>
      </ol>
      <button type="button" className="btn small" onClick={onDismiss}>Dismiss guide</button>
    </section>
  );
}
