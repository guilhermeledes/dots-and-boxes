export function SessionPanel({
  displayName,
  busy,
  onDisplayNameChange,
  onSubmit
}: {
  displayName: string;
  busy: boolean;
  onDisplayNameChange: (value: string) => void;
  onSubmit: (displayName: string) => void;
}) {
  return (
    <section className="panel session-panel" aria-labelledby="session-title">
      <div>
        <p className="section-label">Player</p>
        <h2 id="session-title">Enter lobby</h2>
      </div>
      <form
        className="session-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(displayName);
        }}
      >
        <label htmlFor="display-name">Display name</label>
        <div className="input-row">
          <input
            id="display-name"
            value={displayName}
            maxLength={32}
            placeholder="Ada"
            onChange={(event) => onDisplayNameChange(event.target.value)}
          />
          <button type="submit" disabled={busy}>
            Enter
          </button>
        </div>
      </form>
    </section>
  );
}
