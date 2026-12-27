export const Loading = ({ children = 'Loading' }) => <p className="wrap notice" role="status">{children}…</p>;

export const Problem = ({ error, onRetry }) => (
  <div className="wrap notice" role="alert">
    <p>{error.message}</p>
    {onRetry && <button type="button" className="button quiet" onClick={onRetry}>Try again</button>}
  </div>
);
