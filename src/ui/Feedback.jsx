export const Loading = ({ children = 'Loading' }) => (
  <div className="wrap page loading" role="status">
    <span className="sr-only">{children}…</span>
    <i /><i /><i /><i />
  </div>
);

export const Problem = ({ error, onRetry }) => (
  <div className="wrap notice" role="alert">
    <p>{error.message}</p>
    {onRetry && <button type="button" className="button quiet" onClick={onRetry}>Try again</button>}
  </div>
);
